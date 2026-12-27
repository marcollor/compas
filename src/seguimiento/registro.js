import {save} from '../almacenamiento/biblioteca'
import {todayISO} from '../calendario/fechas'
import {estado} from '../estado'
import {notify} from '../interfaz/avisos'
import {btn,field,form,num} from '../interfaz/dialogo'
import {clock,esc,label,mins,sum} from '../modelo/utiles'
import {planningStart} from '../pantallas/principal'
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
export function finish(i){
 const b=estado.result.events[i]
 finishBlock(b,b.b-b.a,b.b-b.a)
}
export function quickDone(i){
 const b=estado.result.events[i],problem=recordBlock(b,b.b-b.a,b.b-b.a)
 if(problem)return alert(problem)
 save()
 notify('Sesión completada · '+estado.p.subjects[b.s].name,true)
}
export function skipBlock(i){
 const b=estado.result.events[i]
 estado.p.skips=[...(estado.p.skips||[]),{d:b.d,a:b.a,b:b.b,s:b.s}]
 save()
 notify(outcome('Sesión saltada.'),true)
}
export function unskip(i){
 estado.p.skips.splice(i,1)
 save()
}
export const outcome=text=>{
 const left=sum(estado.result.tasks.map(t=>t.left))
 return text+(left?' Quedan '+longTime(left)+' sin hueco antes de los exámenes.':' Todo sigue cabiendo antes de los exámenes.')
}
// Give up the unused part of today that has already passed and replan the rest.
export function replanNow(){
 const d=todayISO(),now=Math.min(1440,Math.ceil(nowMinutes()/5)*5)
 const lost=free({...estado.p,slots:studyPeriods(estado.p).periods}).filter(f=>f.d===d&&f.a<now).map(f=>({d,a:f.a,b:Math.min(f.b,now)}))
 if(!lost.length)return
 estado.p.skips=[...(estado.p.skips||[]),...lost]
 save()
 notify(outcome('Plan recolocado desde las '+clock(now%1440)+'.'),true)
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
  setTimeout(()=>notify(outcome('Días bloqueados.'),true))
 })
}
export function unblockDay(d){
 estado.p.skips=estado.p.skips.filter(x=>!x.day||x.d!==d)
 popup.close()
 save()
 notify('Día recuperado · '+label(d),true)
}
// Study done at any time, even outside the planned availability.
export function addStudy(){
 const open=estado.result.tasks.map(t=>({...t,left:t.m-t.done})).filter(t=>t.left>0)
 if(!open.length)return alert('No quedan actividades pendientes.')
 const today=todayISO()
 if(today<estado.p.start)return alert('El plan empieza el '+label(estado.p.start)+'.')
 const hour=Math.max(0,Math.floor((nowMinutes()-60)/15)*15)
 form('Añadir estudio hecho','<label>Actividad <select>'+open.map(t=>'<option value="'+t.id+'">'+esc(estado.p.subjects[t.s].name+' · '+t.topic+' · '+estado.types[t.type])+' · '+longTime(t.left)+' pendientes</option>').join('')+'</select></label>'+
  field('Fecha',today,'date')+field('Hora de inicio',clock(hour),'time')+'<label>Minutos del plan completados '+num(Math.min(60,open[0].left))+'</label><label>Tiempo real en minutos '+num(Math.min(60,open[0].left))+'</label>',([id,d,time,m,real])=>{
  const t=open.find(t=>t.id===+id),a=mins(time),b=a+Number(real),exam=estado.p.subjects[t.s].end
  const problem=+m>t.left?'A esta actividad le quedan '+t.left+' minutos.':
   d<estado.p.start||d>today?'Elige una fecha entre el '+label(estado.p.start)+' y hoy.':
   b>1440?'La sesión debe terminar el mismo día.':
   d+'T'+clock(b)>exam&&!(b===1440&&d<exam.slice(0,10))?'El examen fue antes de esa hora.':
   estado.p.log.some(l=>l.d===d&&l.a<b&&l.b>a)?'Ya hay una sesión registrada a esa hora.':
   examCuts(estado.p,d).some(x=>x.a<b&&x.b>a)?'A esa hora tienes un examen.':''
  if(problem){alert(problem);return false}
  estado.p.log.push({id:t.id,d,a,b,m:+m,manual:true})
  notify('Estudio añadido',true)
 })
 const [task,,,m,real]=editor.querySelectorAll('input,select')
 task.onchange=()=>m.value=real.value=Math.min(60,open.find(t=>t.id===+task.value).left)
}
export function correctLog(i){
 const item=estado.result.loggedEvents[i],logs=item.parts.map(x=>estado.p.log[x.index])
 const taskFor=l=>estado.result.tasks.find(t=>t.id===l.id)
 form('Corregir registro','<p>'+esc(estado.p.subjects[item.s].name)+' · '+label(item.d)+' · '+clock(item.a)+'</p>'+logs.map(l=>'<h3>'+esc(taskFor(l).topic)+' · '+estado.types[taskFor(l).type]+'</h3><label>Minutos del plan completados '+num(l.m)+'</label><label>Tiempo real en minutos '+num(realMinutes(l))+'</label>').join('')+'<button type=button class=danger>Borrar registro</button>',values=>{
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
 editor.querySelector('.danger').onclick=()=>{
  estado.p.log=estado.p.log.filter(l=>!logs.includes(l))
  popup.close()
  save()
  notify('Registro borrado. El trabajo vuelve al plan.',true)
 }
}
