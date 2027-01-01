import {save} from '../almacenamiento/biblioteca'
import {todayISO} from '../calendario/fechas'
import {estado} from '../estado'
import {notify} from '../interfaz/avisos'
import {btn,field,form,num} from '../interfaz/dialogo'
import {clock,esc,label,mins,sum} from '../modelo/utiles'
import {planningStart,upToDate} from '../pantallas/principal'
import {studyPeriods} from '../planificador/auditoria'
import {examCuts,free} from '../planificador/franjas'
import {longTime,nowMinutes,realMinutes} from './tiempo'

export function recordBlock(b,credit,actual){
 const room=free({...estado.p,slots:studyPeriods(estado.p).periods}).find(f=>f.d===b.d&&f.a<=b.a&&f.b>b.a)
 if(!room)return 'Ese hueco ya está ocupado. Usa «Añadir estudio hecho» en Opciones.'
 if(b.parts.some(x=>!estado.p.tasks.some(t=>t.id===x.id)))return 'Alguna actividad de esta sesión ya no está en el plan.'
 let left=credit
 const logs=[]
 for(const part of b.parts){
  if(!left)break
  const m=Math.min(left,part.m)
  left-=m
  logs.push({id:part.id,d:b.d,m})
 }
 const span=Math.min(actual,room.b-b.a)
 if(span<logs.length)return 'Indica al menos un minuto real por actividad completada.'
 let a=b.a,completed=0,counted=0
 logs.forEach((log,i)=>{
  completed+=log.m
  log.a=a
  log.b=Math.max(a+1,Math.min(b.a+Math.round(span*completed/credit),b.a+span-(logs.length-i-1)))
  a=log.b
  const real=Math.max(1,Math.round(actual*completed/credit)-counted)
  counted+=real
  if(actual>span)log.real=real
 })
 estado.p.log.push(...logs)
}
export function finishBlock(b,credit,actual,after){
 const duration=b.b-b.a
 form('Registrar · '+estado.p.subjects[b.s].name,'<p>'+label(b.d)+' · '+clock(b.a)+' – '+clock(b.b)+'</p><label>Minutos del plan completados, de '+duration+' '+num(credit)+'</label><label>Tiempo real en minutos '+num(actual)+'</label><small>Se guarda en orden desde el inicio de la sesión. Lo que falte se vuelve a programar. Puedes corregirlo después.</small>',([done,real])=>{
  if(+done>duration){alert('La sesión tiene '+duration+' minutos del plan.');return false}
  if(+real>1440){alert('Revisa el tiempo real.');return false}
  const problem=recordBlock(b,+done,+real)
  if(problem){alert(problem);return false}
  after?.()
  notify('Sesión registrada',true)
 })
}
export function finish(i,list='events'){
 const b=estado.result[list][i]
 finishBlock(b,b.b-b.a,b.b-b.a)
}
export function quickDone(i,list='events'){
 const b=estado.result[list][i],problem=recordBlock(b,b.b-b.a,b.b-b.a)
 if(problem)return alert(problem)
 save()
 notify('Sesión completada · '+estado.p.subjects[b.s].name,true)
}
export function skipBlock(i){
 const b=estado.result.events[i]
 estado.p.skips=[...(estado.p.skips||[]),{d:b.d,a:b.a,b:b.b,s:b.s}]
 save()
 announce('Sesión saltada.')
}
export function unskip(i){
 // A recovered gap of today has to be planned again.
 if(estado.p.skips.splice(i,1)[0]?.d===todayISO())delete estado.p.hoy
 save()
}
// Say what happened at once and complete it when the plan is calculated.
export function announce(text){
 notify(text,true)
 upToDate().then(()=>{
  const left=sum(estado.result.tasks.map(t=>t.left))
  notify(text+(left?' Quedan '+longTime(left)+' sin hueco antes de los exámenes.':' Todo sigue cabiendo antes de los exámenes.'),true)
 }).catch(()=>{})
}
export function reorganizeToday(){
 delete estado.p.hoy
 save()
 announce('Hoy reorganizado.')
}
// Give up the unused part of today that has already passed and replan the rest.
export function replanNow(){
 const d=todayISO(),now=Math.min(1440,Math.ceil(nowMinutes()/5)*5)
 const lost=free({...estado.p,slots:studyPeriods(estado.p).periods}).filter(f=>f.d===d&&f.a<now).map(f=>({d,a:f.a,b:Math.min(f.b,now)}))
 if(!lost.length)return
 estado.p.skips=[...(estado.p.skips||[]),...lost]
 delete estado.p.hoy
 save()
 announce('Plan recolocado desde las '+clock(now%1440)+'.')
}
export function blockDays(){
 const today=planningStart()
 const blocked=[...new Set((estado.p.skips||[]).filter(x=>x.day&&x.d>=today).map(x=>x.d))].sort()
 form('No puedo estudiar',field('Desde',today,'date')+field('Hasta',today,'date')+'<small>Las sesiones de esos días se reparten entre los demás. Lo ya registrado se conserva.</small>'+
  (blocked.length?'<h3>Días bloqueados</h3>'+blocked.map(d=>'<div class=row><span style="margin-right:auto">'+label(d)+'</span>'+btn('Recuperar','unblockDay(&quot;'+d+'&quot;)')+'</div>').join(''):''),([from,to])=>{
  if(from<today||to<from){alert('Elige un intervalo desde el '+label(today)+'.');return false}
  const lost=free({...estado.p,slots:studyPeriods(estado.p).periods}).filter(f=>f.d>=from&&f.d<=to).map(({d,a,b})=>({d,a,b,day:true}))
  if(!lost.length){alert('No hay huecos libres en esos días.');return false}
  estado.p.skips=[...(estado.p.skips||[]),...lost]
  setTimeout(()=>announce('Días bloqueados.'))
 })
}
export function unblockDay(d){
 estado.p.skips=estado.p.skips.filter(x=>!x.day||x.d!==d)
 popup.close()
 if(d===todayISO())delete estado.p.hoy
 save()
 notify('Día recuperado · '+label(d),true)
}
// Study done at any time, even outside the planned availability. It can also
// take the place of what was already recorded in those hours.
export function addStudy(d){
 studyForm({d})
}
export function studyInstead(i,list='events'){
 const b=estado.result[list][i]
 studyForm({d:b.d,a:b.a,b:b.b,id:b.parts[0].id})
}
export function changeLog(i){
 const item=estado.result.loggedEvents[i]
 studyForm({d:item.d,a:item.a,b:item.b,id:item.parts[0].id,replace:item.parts.map(x=>estado.p.log[x.index])})
}
function studyForm({d,a,b,id,replace=[]}={}){
 const today=todayISO()
 if(today<estado.p.start)return alert('El plan empieza el '+label(estado.p.start)+'.')
 const tasks=estado.p.tasks
 if(!tasks.length)return alert('Primero añade actividades en el presupuesto.')
 const pending=(t,without=replace)=>t.m-(t.credit||0)-sum(estado.p.log.filter(l=>l.id===t.id&&!without.includes(l)).map(l=>l.m))
 // Pending activities first, then the finished ones.
 const planned=new Map(estado.result.tasks.map(t=>[t.id,t.m-t.done]))
 const open=estado.result.tasks.filter(t=>planned.get(t.id)>0)
 const list=[...open,...tasks.filter(t=>!open.some(x=>x.id===t.id))]
 const first=list.find(t=>t.id===id)||list[0]
 if(a===undefined){
  d??=today
  // For a past day there is no "now": start in the afternoon.
  a=d<today?16*60:Math.max(0,Math.floor((nowMinutes()-60)/15)*15)
  b=Math.min(1440,a+(pending(first)>0?Math.min(60,pending(first)):60))
 }
 const option=t=>'<option value="'+t.id+'"'+(t.id===first.id?' selected':'')+'>'+esc(estado.p.subjects[t.s].name+' · '+t.topic+' · '+estado.types[t.type])+' · '+(pending(t)>0?longTime(pending(t))+' pendientes':'completada')+'</option>'
 const suggested=(t,minutes)=>Math.max(1,pending(t)>0?Math.min(minutes,pending(t)):minutes)
 form(replace.length?'Cambiar registro':'Añadir estudio hecho',
  (replace.length>1?'<p>Sustituye las '+replace.length+' actividades de este registro por una.</p>':'')+
  '<label>Actividad <select>'+list.map(option).join('')+'</select></label>'+field('Fecha',d,'date')+field('Desde',clock(a),'time')+field('Hasta',clock(b%1440),'time')+
  '<label>Minutos del plan completados '+num(replace.length?Math.max(1,sum(replace.map(l=>l.m))):suggested(first,b-a))+'</label><small>Si ya estás estudiando, pon la hora a la que vas a terminar.</small>',([id,d,from,to,m])=>{
  const t=tasks.find(t=>t.id===+id),a=mins(from),b=to==='00:00'?1440:mins(to),exam=estado.p.subjects[t.s].end
  const problem=d<estado.p.start||d>today?'Elige una fecha entre el '+label(estado.p.start)+' y hoy.':
   !(b>a)?'La hora final debe ser posterior a la inicial.':
   d+'T'+clock(b%1440)>exam&&!(b===1440&&d<exam.slice(0,10))?'El examen fue antes de esa hora.':
   examCuts(estado.p,d).some(x=>x.a<b&&x.b>a)?'A esa hora tienes un examen.':''
  if(problem){alert(problem);return false}
  const clash=estado.p.log.filter(l=>!replace.includes(l)&&l.d===d&&l.a<b&&l.b>a)
  const describe=l=>{const x=tasks.find(t=>t.id===l.id);return clock(l.a)+' – '+clock(l.b%1440)+' · '+estado.p.subjects[x.s].name+' · '+x.topic}
  if(clash.length&&!confirm('Ya hay estudio registrado a esa hora:\n'+clash.map(describe).join('\n')+'\n\n¿Sustituirlo? Lo sustituido vuelve a quedar pendiente.'))return false
  const gone=[...replace,...clash]
  let extra=+m-Math.max(0,pending(t,gone))
  // Time marked as done in the budget has no hours yet: this entry can give it some.
  const moved=Math.min(extra,t.credit||0)
  let credit=0
  if(moved>0&&confirm('En el presupuesto esta actividad tiene '+t.credit+' minutos hechos sin hora. ¿Son '+moved+' de ellos los de este registro?')){credit=moved;extra-=moved}
  if(extra>0){
   if(!confirm('A esta actividad le quedan '+Math.max(0,pending(t,gone))+' minutos. ¿Ampliar su presupuesto en '+extra+' minutos?'))return false
   t.m+=extra
  }
  if(credit)t.credit-=credit
  estado.p.log=estado.p.log.filter(l=>!gone.includes(l))
  estado.p.log.push({id:t.id,d,a,b,m:+m,manual:true})
  notify(replace.length?'Registro cambiado':'Estudio añadido',true)
 })
 // Keep the completed minutes in step with the times until they are typed.
 const [task,,from,to,done]=editor.querySelectorAll('input,select')
 let typed=false
 done.oninput=()=>typed=true
 task.onchange=from.onchange=to.onchange=()=>{
  const minutes=(to.value==='00:00'?1440:mins(to.value))-mins(from.value)
  if(!typed&&minutes>0)done.value=suggested(tasks.find(t=>t.id===+task.value),minutes)
 }
}
export function correctLog(i){
 const item=estado.result.loggedEvents[i],logs=item.parts.map(x=>estado.p.log[x.index])
 const taskFor=l=>estado.result.tasks.find(t=>t.id===l.id)
 form('Corregir registro','<p>'+esc(estado.p.subjects[item.s].name)+' · '+label(item.d)+' · '+clock(item.a)+'</p>'+logs.map(l=>'<h3>'+esc(taskFor(l).topic)+' · '+estado.types[taskFor(l).type]+'</h3><label>Minutos del plan completados '+num(l.m)+'</label><label>Tiempo real en minutos '+num(realMinutes(l))+'</label>').join('')+'<button type=button class="manualTool change">Cambiar actividad u hora</button> <button type=button class=danger>Borrar registro</button>',values=>{
  const spare=new Map()
  for(let k=0;k<logs.length;k++){
   const t=taskFor(logs[k]),extra=+values[2*k]-logs[k].m
   spare.set(t,(spare.get(t)??t.m-t.done)-extra)
   if(spare.get(t)<0){alert(t.topic+': supera el tiempo previsto en el presupuesto.');return false}
   if(+values[2*k+1]>1440){alert('Revisa el tiempo real.');return false}
  }
  const {periods}=studyPeriods(estado.p)
  logs.forEach((l,k)=>{
   const real=+values[2*k+1]
   l.m=+values[2*k]
   if(!(l.b>l.a)){l.real=real;return}
   const stops=[1440,...estado.p.log.filter(x=>x!==l&&x.d===l.d&&x.a>l.a).map(x=>x.a),...examCuts(estado.p,l.d).filter(x=>x.a>l.a).map(x=>x.a),...(estado.p.skips||[]).filter(x=>x.d===l.d&&x.a>l.a).map(x=>x.a)]
   if(!l.manual)stops.push(...periods.filter(([d,a,b])=>d===l.d&&a<=l.a&&b>l.a).map(x=>x[2]))
   l.b=l.a+Math.max(1,Math.min(real,Math.min(...stops)-l.a))
   if(real>l.b-l.a)l.real=real
   else delete l.real
  })
  notify('Registro corregido',true)
 })
 editor.querySelector('.change').onclick=()=>{
  popup.close()
  changeLog(i)
 }
 editor.querySelector('.danger').onclick=()=>{
  estado.p.log=estado.p.log.filter(l=>!logs.includes(l))
  popup.close()
  save()
  notify('Registro borrado. El trabajo vuelve al plan.',true)
 }
}
