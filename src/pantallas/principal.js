import {save} from '../almacenamiento/biblioteca'
import {paintToday} from '../calendario/color-hoy'
import {monday,spanButton,todayISO} from '../calendario/fechas'
import {scheduleGrid} from '../calendario/rejilla'
import {statsView} from '../estadisticas/estadisticas'
import {estado} from '../estado'
import {availability} from '../intercambio/disponibilidad'
import {calendarActivities,calendarGroups} from '../intercambio/exportar-ics'
import {btn} from '../interfaz/dialogo'
import {activityNames,budgetTypes} from '../modelo/plan'
import {clock,day,esc,h,label,sum} from '../modelo/utiles'
import {drawSteps} from './asistente'
import {todayView} from './hoy'
import {budgetRow,cancelPreview,drawSummary,leaveBudget,refreshBudget,subjectFirstPicker,subjectReviewPicker} from './presupuesto'
import {studyPeriods} from '../planificador/auditoria'
import {examTime,free} from '../planificador/franjas'
import {sinMarcar,todayKept} from '../planificador/hoy'
import {provisional} from '../planificador/provisional'
import {channel,WAIT} from '../planificador/segundo-plano'
import {share} from '../planificador/recortes'
import {keepForecast} from '../seguimiento/prevision'
import {realMinutes} from '../seguimiento/tiempo'

export function navigate(index){
 if(index===estado.tab||!leaveBudget())return
 estado.tab=index
 render()
 tabs.querySelector('[data-tab="'+index+'"]').focus({preventScroll:true})
}
export function planningStart(){
 const today=todayISO()
 return estado.p.start>today?estado.p.start:today
}
const calculation=channel()
let waiting=[],held
const inputNow=()=>planningStart()+JSON.stringify(estado.p)
export const isFresh=()=>estado.plannedInput===inputNow()
// Sessions of day d may still change.
export const changing=d=>!!estado.result?.stale&&(d>todayISO()||d===todayISO()&&!todayKept(estado.p,d))
export const mark=d=>changing(d)?' data-calc':''
function settle(error){
 const list=waiting
 waiting=[]
 for(const [resolve,reject] of list)error?reject(error):resolve()
}
export function forgetPlan(){
 clearTimeout(held)
 cancelPreview()
 calculation.cancel()
 estado.base=estado.result=undefined
 estado.plannedInput=null
 workspace.classList.remove('recalc')
 settle()
}
// Wait for the plan that matches what is on screen, without waiting for more changes.
export function upToDate(){
 if(isFresh())return Promise.resolve()
 return new Promise((resolve,reject)=>{
  waiting.push([resolve,reject])
  if(calculation.key!==inputNow())render()
  calculation.flush()
 })
}
export const hurry=()=>calculation.flush()
function receive(input,error,result){
 clearTimeout(held)
 if(calculation.key!==input)return
 // The plan changed without redrawing, or a new day started.
 if(input!==inputNow()){calculation.clear();return render()}
 if(error){
  calculation.clear()
  console.error(error)
  alerts.querySelector('.calcNote')?.replaceChildren('No se pudo calcular el plan. Exporta una copia y recarga la página.')
  return settle(error)
 }
 // Do not move things under an open dialog or a drag.
 if(!waiting.length&&(popup.open||estado.drag||estado.zoomDrag||estado.topicDrag)){
  held=setTimeout(receive,300,input,error,result)
  return
 }
 calculation.clear()
 store(input,result)
 // Unsaved budget edits stay on screen.
 if(estado.tab===2&&(estado.planHistory.current.rows||view.contains(document.activeElement))){
  workspace.classList.remove('recalc')
  alerts.querySelector('.calcNote')?.remove()
  refreshBudget()
 }else{
  // The save notice may be newer than the one render writes.
  const hint=modeHint.textContent
  render()
  modeHint.textContent=hint
 }
 setShortage.quiet=false
 settle()
}
function store(input,result){
 result.events=calendarGroups(estado.p,result.blocks)
 result.loggedEvents=loggedGroups()
 result.missedEvents=missedGroups()
 estado.base=estado.result=result
 estado.plannedInput=input
 keepForecast()
}
const missedGroups=()=>calendarGroups(estado.p,sinMarcar(estado.p,todayISO()))
function loggedGroups(){
 const logs=estado.p.log.map((l,index)=>({...l,index})).sort((a,b)=>a.d.localeCompare(b.d)||a.a-b.a)
 return calendarGroups(estado.p,logs.map(l=>({...l,s:estado.p.tasks.find(t=>t.id===l.id).s,parts:[{id:l.id,m:l.m,real:l.b-l.a,index:l.index}]})))
}
// Show the last result at once and calculate the new one in the background.
function updatePlan(){
 const input=inputNow()
 if(input===estado.plannedInput){
  clearTimeout(held)
  calculation.cancel()
  estado.result=estado.base
  // Un día nuevo puede dejar sesiones sin marcar aunque el plan no haya cambiado.
  estado.result.missedEvents=missedGroups()
  setShortage.quiet=false
  settle()
  return
 }
 if(calculation.key!==input){
  clearTimeout(held)
  const data={p:JSON.parse(JSON.stringify(estado.p)),today:todayISO()}
  calculation.start(input,estado.base&&!waiting.length?WAIT:0,()=>data,(error,result)=>receive(input,error,result))
 }
 estado.result=provisional(estado.p,estado.base,planningStart())
 estado.result.events=calendarGroups(estado.p,estado.result.blocks)
 estado.result.loggedEvents=loggedGroups()
 estado.result.missedEvents=missedGroups()
}
export function refreshPlanningDay(){
 if(!workspace.hidden&&!document.hidden&&estado.tab>2&&!popup.open&&!loading.open&&estado.result&&(estado.result.planningStart!==planningStart()||estado.tab===4&&!view.contains(document.activeElement)))render()
}
export function setShortage(mode){
 estado.p.shortage=mode
 setShortage.quiet=true
 save()
 view.ownerDocument.querySelector('#shortage [aria-pressed=true]')?.focus({preventScroll:true})
}
export function planAdvice(){
 if(estado.result.canSpread){
  const spread=estado.result.stale?estado.p.shortage==='spread':!!estado.result.spread
  const rows=estado.p.subjects.map((s,i)=>({s,c:estado.result.coverage[i]})).filter(x=>x.c.total&&x.s.end.slice(0,10)>=estado.result.planningStart).sort((a,b)=>a.s.end.localeCompare(b.s.end))
  const option=(mode,on,title,text)=>'<button type=button class="'+(on?'on':'')+'" aria-pressed="'+on+'" onclick="setShortage(&quot;'+mode+'&quot;)"><b>'+title+'</b><small>'+text+'</small></button>'
  alerts.insertAdjacentHTML('beforeend','<section id=shortage><h3>No cabe todo · ¿Cómo repartes el recorte?</h3><div class=shortageModes>'+
   option('first',!spread,'Asegurar los primeros exámenes','Lo que falta recae en los últimos.')+
   option('spread',spread,'Repartir entre todos','Cada examen pierde una parte parecida.')+'</div>'+
   rows.map(x=>{
    const percent=Math.floor(100*share(x.c)+1e-6)
    return '<div class=shortageRow><span>'+esc(x.s.name)+'</span><progress aria-label="'+esc(x.s.name)+'" max=100 value="'+percent+'"></progress><b>'+percent+' %</b><small>'+h(x.c.covered)+' de '+h(x.c.total)+'</small></div>'
   }).join('')+'<small>'+(spread?'En cada asignatura se conservan los primeros temas del presupuesto. ':'')+'Los porcentajes incluyen lo que ya has hecho.</small></section>')
 }
}
export function render(){
 cancelPreview()
 drawSteps()
 estado.types=activityNames(estado.p)
 updatePlan()
 const stale=!!estado.result.stale
 workspace.classList.toggle('recalc',stale)
 let {tasks,events:blocks,warnings}=estado.result
 let total=sum(tasks.map(t=>t.m)),pending=sum(tasks.map(t=>t.m-t.done)),scheduled=sum(blocks.map(b=>b.b-b.a))
 const failed=message.textContent.startsWith('No se pudo guardar')
 modeHint.classList.toggle('unsaved',failed)
 modeHint.textContent=failed?message.textContent:'Guardado automático en este navegador'
 title.textContent=estado.p.name
 drawSummary(total,pending,scheduled,stale)
 tabs.innerHTML=[[4,'Hoy'],[3,'Calendario'],[5,'Estadísticas'],[0,'Exámenes'],[1,'Disponibilidad'],[2,'Presupuesto']].map(([i,v])=>'<button data-tab='+i+' class="'+(estado.tab===i?'on':'')+'" aria-pressed="'+(estado.tab===i)+'" onclick="navigate('+i+')">'+v+'</button>').join('')
 alerts.innerHTML=warnings.map(w=>'<div class=warn>'+esc(w)+'</div>').join('')+(pending>scheduled?'<details class=warn><summary>Sin programar · '+h(pending-scheduled)+' · Revisar fechas, mínimos y repasos</summary>'+tasks.filter(t=>t.left).map(t=>esc(estado.p.subjects[t.s].name+' · '+t.topic)+' · '+estado.types[t.type]+' '+h(t.left)+'<br>').join('')+'</details>':'')
 const problems=estado.result.empty?[]:estado.result.critical
 if(problems.length){
  const heading='Alerta crítica · Revisa el calendario'
  alerts.insertAdjacentHTML('afterbegin','<section class=critical role=alert><b>'+heading+'</b><p>'+esc(problems[0])+'</p>'+(problems.length>1?'<details><summary>Ver más incidencias ('+(problems.length-1)+')</summary>'+problems.slice(1).map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>':'')+'<small>Revisa el presupuesto y las franjas antes de exportar.</small></section>')
  const notice=heading+'\n\n'+problems.slice(0,5).join('\n')+(problems.length>5?'\nConsulta el resto de avisos en la página.':'')
  if(!stale&&estado.tab===3&&notice!==estado.lastCritical){estado.lastCritical=notice;if(!setShortage.quiet)alert(notice)}
 }
 if(!stale&&(estado.tab!==3||!problems.length))estado.lastCritical=''
 if(estado.tab===3)planAdvice()
 if(estado.tab>3)alerts.innerHTML=problems.length?'<div class="warn row"><span>'+(tasks.some(t=>t.left)?'No cabe todo el estudio antes de los exámenes.':'El calendario tiene incidencias.')+'</span>'+btn('Ver en el calendario','navigate(3)')+'</div>':''
 else if(warnings.length>2){
  const list=document.createElement('details')
  list.innerHTML='<summary>'+warnings.length+' avisos de planificación</summary>'
  list.append(...alerts.querySelectorAll('div.warn'))
  alerts.prepend(list)
 }
 if(stale&&!estado.wizard)alerts.insertAdjacentHTML('afterbegin','<div class=calcNote role=status data-calc>'+(estado.result.empty?'Organizando tu calendario…':'Actualizando el plan…')+'</div>')
 let html=''
 if(estado.tab===0){
 html='<div class=examIntro><p>Indica la fecha, la hora y la duración de cada examen.</p><button class=on onclick=subject()>＋ Añadir examen</button></div>'
 if(!estado.p.subjects.length)html='<section class=startPlan><div><h3>Añade tu primer examen</h3><p>Indica la fecha y la duración. Después elige cuándo puedes estudiar y cuántas horas dedicar a cada tema.</p></div><button class=on onclick=subject()>＋ Añadir examen</button></section>'
 estado.p.subjects.forEach((s,i)=>html+='<section class="row examRow"><h3>'+esc(s.name)+'</h3><time>'+label(s.end.slice(0,10))+' · '+examTime(s)+'</time><span>'+h(sum(tasks.filter(t=>t.s===i).map(t=>t.m-t.done)))+' pendientes</span>'+btn('Editar','subject('+i+')')+'</section>')
 }
 if(estado.tab===1)html=availability()
 if(estado.tab===2){
 html='<div class=row><h3>Horas por tema</h3><button class=on onclick="generateQueue()">Guardar y ver calendario →</button></div><details class=guide><summary>Cómo rellenar las horas · 0,5 h = 30 min</summary><p>En Reserva, escribe las horas previstas. En Hecho, incluye el tiempo ya registrado. El avance manual se fecha hoy. Deja en blanco las actividades que no uses. Ajusta el orden y la alternancia en Configuración → Actividades.</p><p>Arrastra los seis puntos para priorizar un tema, o usa Alt + ↑ o ↓. Elige la cantidad de repasos en la cabecera de cada asignatura. Ajusta la duración de cada tema en pasos de 5 minutos o deja el campo vacío para usar la duración general. Hecho se expresa en horas.</p></details>'
 if(!estado.p.subjects.length)html='<section><h3>Primero añade un examen</h3><p>Después podrás asignar horas a cada tema.</p>'+btn('Añadir examen','subject()')+'</section>'
 estado.p.subjects.forEach((s,i)=>{
 let list=tasks.filter(t=>t.s===i)

 html+='<section><div class=row><h3>'+esc(s.name)+' · <span id="budgetSum'+i+'">'+h(sum(list.map(t=>t.m)))+'</span></h3>'+subjectReviewPicker(s,i)+'</div>'+subjectFirstPicker(i)
 if(estado.tab===2){
 html+='<div class=scroll><table class=budget><thead><tr><th aria-label="Orden"></th><th>Tema</th><th aria-label="Tipo de fila"></th>'+budgetTypes(estado.p).map(type=>'<th>'+estado.types[type]+'</th>').join('')+'<th>Total</th><th aria-label="Acciones"></th></tr></thead><tbody id=budget'+i+'>'
 for(const topic of new Set(list.map(t=>t.topic)))html+=budgetRow(i,topic,list)
 if(!list.length)html+=budgetRow(i)
 html+='</tbody></table></div><div class=addTopicBar><button type=button aria-label="Añadir tema" onclick="appendBudgetRow('+i+')"><span aria-hidden=true>＋</span><span class=addTopicText>Añadir tema</span></button></div>'
 }
 html+='</section>'
 })
 }

 if(estado.tab===4)html=todayView()
 if(estado.tab===5)html=statsView()
 let notes=''
 if(estado.tab===3){
 if(!tasks.length)html='<div class=guide>'+(!estado.p.subjects.length?'Añade un examen para empezar. '+btn('Ir a exámenes','navigate(0)'):'Asigna horas a tus temas para generar sesiones. '+btn('Ir al presupuesto','navigate(2)'))+'</div>'
 else if(!estado.p.slots.length)html='<div class=guide>Define cuándo puedes estudiar. '+btn('Ir a disponibilidad','navigate(1)')+'</div>'
 const target=Math.max(estado.p.min,estado.p.continuousMin||90)
 if(estado.result.dailyLimit&&pending>0){
  const duration=m=>[Math.floor(m/60)?Math.floor(m/60)+' h':'',m%60?m%60+' min':''].filter(Boolean).join(' ')
  notes+='<details class=guide id=dailyGoal><summary>Tope diario · '+duration(estado.result.dailyLimit)+' · Desde el '+label(estado.result.planningStart)+'</summary>'+
   '<p>Se cuenta el tiempo de estudio, los repasos y las horas registradas. El planificador prueba incrementos de 30 min y compara el reparto diario y los tramos largos. Los días pasados conservan lo registrado y lo que quedó sin marcar.</p>'+
   estado.result.dailySteps.map(step=>'<div>'+(step.limit===estado.result.dailyLimit?'✓ ':'')+duration(step.limit)+' · '+(step.pending?duration(step.pending)+' sin fecha':'Todo programado')+'</div>').join('')+'</details>'
 }
 const runs=[]
 for(const b of blocks){
  const last=runs.at(-1)
  if(last&&last.d===b.d&&last.s===b.s&&last.b===b.a)last.b=b.b
  else runs.push({d:b.d,s:b.s,a:b.a,b:b.b})
 }
 const longer=runs.filter(x=>x.b-x.a>target)
 if(longer.length)notes+='<details class=guide><summary>Tramos de más de '+target+' min seguidos · '+longer.length+' en el plan</summary><p>El planificador prueba ampliaciones de 30 min para encajar el trabajo antes de los exámenes. Los repasos finales consecutivos se mantienen juntos.</p>'+longer.map(x=>'<div>'+label(x.d)+' · '+clock(x.a)+' – '+clock(x.b)+' · '+esc(estado.p.subjects[x.s].name)+' · '+(x.b-x.a)+' min</div>').join('')+'</details>'
 let start=estado.calendarMode==='month'?monday(estado.cursor.slice(0,8)+'01'):estado.calendarMode==='week'?monday(estado.cursor):estado.cursor
 const range=estado.calendarMode==='month'?new Date(estado.cursor+'T12:00').toLocaleDateString('es-ES',{month:'long',year:'numeric'}):label(start)+' — '+label(day(start,estado.calendarMode==='three'?2:6))+' '+day(start,estado.calendarMode==='three'?2:6).slice(0,4)
 html+='<section class=planner><div class=period>'+btn('‹','moveCalendar(-1)')+'<h3>'+range+'</h3>'+btn('›','moveCalendar(1)')+btn('Hoy','switchCalendar(calendarMode,todayISO())')+btn('Inicio','switchCalendar(calendarMode,planningStart())')+'</div>'
 html+='<div class=calendarActions><div class=viewPicker><button class="'+(estado.calendarMode==='queue'?'on':'')+'" onclick="switchCalendar(&quot;queue&quot;)">Cola diaria</button>'+spanButton(3,'3 días','three')+spanButton(7,'Semana','week')+spanButton(0,'Mes','month')+'</div>'+'<button type=button class=manualTool onclick="addStudy()">＋ Estudio</button>'+btn('＋ Franja','slot(undefined,cursor)')+btn('↓ Descargar .ics','exportCalendar()')+'<button type=button data-google onclick="syncGoogle()">⟳ Sincronizar</button>'+'</div></section>'
 if(estado.calendarMode!=='queue')html+=scheduleGrid(start)
 else{
 for(let j=0;j<7;j++){
 let d=day(start,j)
 let list=blocks.filter(b=>b.d===d)
 let logs=estado.result.loggedEvents.filter(l=>l.d===d)
 let available=sum(free({...estado.p,start:estado.result.planningStart,slots:studyPeriods(estado.p).periods}).filter(f=>f.d===d).map(f=>f.b-f.a))
 const missed=estado.result.missedEvents.map((b,i)=>({...b,i})).filter(b=>b.d===d)
 html+='<section><div class=row><h3'+mark(d)+'>'+label(d)+'</h3>'+(missed.length?h(sum(missed.map(b=>b.b-b.a)))+' sin marcar':h(available-sum(list.map(b=>b.b-b.a)))+' libres')+'</div>'
 for(const s of estado.p.subjects.filter(s=>s.end.startsWith(d)))html+='<p class=exam><b>Examen · '+esc(s.name)+'</b> · '+examTime(s)+'</p>'
 estado.p.slots.forEach(([date,a,b],i)=>{if(date===d)html+=btn(clock(a)+' – '+clock(b)+' ✎','slot('+i+')')+' '+btn('Eliminar franja','removeSlot('+i+')')+' '})
 for(const l of logs){
  html+='<p>✓ '+clock(l.a)+' – '+clock(l.b)+' · '+esc(estado.p.subjects[l.s].name+' · '+l.activity+' · '+l.topics.join(' / '))+' · '+h(sum(l.parts.map(x=>x.m)))+' completadas · '+h(sum(l.parts.map(x=>realMinutes(estado.p.log[x.index]))))+' reales '+btn('Corregir','correctLog('+estado.result.loggedEvents.indexOf(l)+')')+'</p>'
 }
 for(const m of missed){
  const where=m.i+',&quot;missedEvents&quot;'
  html+='<p class=missedRow>Sin marcar · '+clock(m.a)+' – '+clock(m.b)+' · '+esc(estado.p.subjects[m.s].name+' · '+m.activity+' · '+m.topics.join(' / '))+' <button type=button class=manualTool onclick="quickDone('+where+')">✓ Hecha</button> <button type=button class=manualTool onclick="finish('+where+')">A medias</button> <button type=button class=manualTool onclick="studyInstead('+where+')">Hice otra cosa</button></p>'
 }
 for(const rest of estado.result.breaks.filter(x=>x.d===d))html+='<p class=rest>Descanso · '+clock(rest.a)+' – '+clock(rest.b)+'</p>'
 for(let b of list){
 html+='<div class=block style="background:'+['#e7e8ff','#fff1df','#dff2e9','#fae6f1','#fff5cc'][b.s%5]+'"><div class=row><h3>'+clock(b.a)+' – '+clock(b.b)+' · '+esc(estado.p.subjects[b.s].name)+' · '+esc(b.activity)+'</h3>'+btn('Registrar avance','finish('+blocks.indexOf(b)+')')+'</div>'+calendarActivities([b]).map(x=>{
  const t=estado.p.tasks.find(v=>v.id===x.id)
  return '<div class=activityRow><time>'+clock(x.a)+' – '+clock(x.b)+'</time><b>'+(t.type===1?'Teoría':estado.types[t.type])+'</b><span>'+esc(t.topic)+'</span><small>'+(x.b-x.a)+' min</small></div>'
 }).join('')+'</div>'
 }
 html+='</section>'
 }
 }
 }
 view.innerHTML=html+notes
 if(estado.wizard&&estado.tab===2)view.querySelector('button[onclick="generateQueue()"]')?.remove()
 if(estado.tab===1)paintToday(estado.todayColor)
}
// Se llama una vez desde main.js.
export function iniciarPrincipal(){
document.addEventListener('visibilitychange',refreshPlanningDay)
setInterval(refreshPlanningDay,60000)
 estado.lastCritical=''
}
