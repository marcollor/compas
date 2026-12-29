import {todayISO} from '../calendario/fechas'
import {estado} from '../estado'
import {btn} from '../interfaz/dialogo'
import {clock,day,esc,h,label,mins,sum,weekday} from '../modelo/utiles'
import {planningStart,render} from '../pantallas/principal'
import {studyPeriods} from '../planificador/auditoria'
import {free} from '../planificador/franjas'
import {longTime,nowMinutes,realMinutes} from '../seguimiento/tiempo'

export function pickRange(mode){estado.statsRange=mode;render()}
export function studyDays(){
 const days=new Map()
 for(const l of estado.p.log)days.set(l.d,(days.get(l.d)||0)+realMinutes(l))
 return days
}
// Days without planned study neither add to the streak nor break it.
export function studyStreak(days){
 const today=todayISO()
 let count=0
 for(let d=today;d>=estado.p.start;d=day(d,-1)){
  if(days.has(d))count++
  else if(d<today&&estado.p.planned?.[d])break
 }
 return count
}
export function examOutlook(){
 const start=planningStart(),today=todayISO(),now=nowMinutes()
 const windows=free({...estado.p,start,slots:studyPeriods(estado.p).periods.filter(([d])=>d>=start)}).map(f=>f.d===today?{...f,a:Math.max(f.a,now)}:f).filter(f=>f.b>f.a)
 const until=e=>sum(windows.map(f=>f.d<e.slice(0,10)?f.b-f.a:f.d===e.slice(0,10)?Math.max(0,Math.min(f.b,mins(e.slice(11)))-f.a):0))
 const credit=sum(estado.p.log.map(l=>l.m)),pace=credit>=180?sum(estado.p.log.map(realMinutes))/credit:1
 const needs=estado.p.subjects.map((s,i)=>sum(estado.result.tasks.filter(t=>t.s===i).map(t=>t.m-t.done)))
 const exams=estado.p.subjects.map((s,i)=>{
  const need=sum(estado.p.subjects.map((x,k)=>x.end<=s.end&&x.end>today+'T'+clock(now)?needs[k]:0))
  return {s:i,past:s.end<=today+'T'+clock(now),need:needs[i],left:sum(estado.result.tasks.filter(t=>t.s===i).map(t=>t.left)),margin:Math.round(until(s.end)-need*pace)}
 }).sort((a,b)=>estado.p.subjects[a.s].end.localeCompare(estado.p.subjects[b.s].end))
 return {pace,exams}
}
export function statsView(){
 if(!estado.p.tasks.length)return '<div class=guide>Las estadísticas aparecerán cuando el plan tenga temas. '+btn('Ir al presupuesto','navigate(2)')+'</div>'
 const today=todayISO(),days=studyDays(),planned=estado.p.planned||{}
 const total=sum(estado.result.tasks.map(t=>t.m)),done=sum(estado.result.tasks.map(t=>t.done)),real=sum([...days.values()])
 const manual=sum(estado.p.tasks.map(t=>t.credit||0))
 const past=Object.keys(planned).filter(d=>d<=today&&planned[d]>0)
 const goal=sum(past.map(d=>planned[d])),met=sum(estado.p.log.filter(l=>past.includes(l.d)).map(l=>l.m))
 const tile=(name,value,note)=>'<section><small>'+name+'</small><b>'+value+'</b><small>'+note+'</small></section>'
 const streak=studyStreak(days),busy=estado.result.stale?' data-calc':''
 let html='<div class=tiles>'+
  tile('Avance del plan',Math.floor(100*done/total+1e-6)+' %',h(done)+' de '+h(total))+
  tile('Estudio registrado',h(real),days.size?h(real/days.size)+' por día de estudio':'Registra tu primera sesión')+
  tile('Cumplimiento',goal?Math.round(100*met/goal)+' %':'—',goal?h(met)+' de '+h(goal)+' hasta hoy':'Desde el primer día con plan')+
  tile('Racha',streak+(streak===1?' día':' días'),'Los días sin plan no la rompen')+'</div>'
 // One column per day: the light bar is the plan, the dark one is real study.
 const lastDay=[...Object.keys(planned),...days.keys(),today].sort().at(-1)
 const shortStart=day(today,-13)>estado.p.start?day(today,-13):estado.p.start
 const from=estado.statsRange==='all'?estado.p.start:shortStart
 const to=estado.statsRange==='all'?lastDay:day(from,13)
 const list=[]
 for(let d=from;d<=to&&list.length<400;d=day(d,1))list.push({d,plan:planned[d]||0,real:days.get(d)||0})
 const step=Math.max(1,Math.ceil(Math.max(0,...list.map(x=>Math.max(x.plan,x.real)))/120)),top=step*120
 const words=x=>(x.d>today?'Previstas ':'Previstas ')+longTime(x.plan)+(x.d>today?'':' · Reales '+longTime(x.real))
 html+='<section><div class=statsHead><h3'+busy+'>Horas por día</h3><div class=viewPicker><button aria-pressed="'+(estado.statsRange==='short')+'" class="'+(estado.statsRange==='short'?'on':'')+'" onclick="pickRange(&quot;short&quot;)">14 días</button><button aria-pressed="'+(estado.statsRange==='all')+'" class="'+(estado.statsRange==='all'?'on':'')+'" onclick="pickRange(&quot;all&quot;)">Todo el plan</button></div></div>'+
  '<div class=legend><span><i class=keyPlan></i>Previstas</span><span><i class=keyReal></i>Reales</span></div>'+
  '<div class=bars><div class=axis>'+[0,.5,1].map(v=>'<span style="bottom:'+100*v+'%">'+step*2*v+' h</span>').join('')+'</div><div class=plotScroll><div class=plot>'+
  list.map(x=>'<button type=button class="dayBar '+(x.d===today?'isToday':'')+'" aria-label="'+label(x.d)+'. '+words(x)+'"><span class=area><i class=keyPlan style="height:'+100*x.plan/top+'%"></i><i class=keyReal style="height:'+100*x.real/top+'%"></i></span><em>'+Number(x.d.slice(8))+'\n'+(x.d===from||x.d.endsWith('-01')?new Date(x.d+'T12:00').toLocaleDateString('es-ES',{month:'short'}):'LMXJVSD'[weekday(x.d)])+'</em><span class=tip><b>'+label(x.d)+'</b><br>'+words(x).replace(' · ','<br>')+'</span></button>').join('')+'</div></div></div>'+
  (manual?'<p><small>'+h(manual)+' apuntadas en Presupuesto cuentan en el avance, pero no tienen un día asignado.</small></p>':'')+
  '<details><summary>Ver como tabla</summary><div class=scroll><table class=dataTable><thead><tr><th>Día</th><th>Previstas</th><th>Reales</th></tr></thead><tbody>'+list.map(x=>'<tr><td>'+label(x.d)+'</td><td>'+longTime(x.plan)+'</td><td>'+(x.d>today?'—':longTime(x.real))+'</td></tr>').join('')+'</tbody></table></div></details></section>'
 const {pace,exams}=examOutlook()
 html+='<section><h3'+busy+'>¿Llegas a cada examen?</h3>'+exams.map(x=>{
  const s=estado.p.subjects[x.s]
  const [style,name,text]=x.past?['','Hecho',x.need?h(x.need)+' quedaron sin completar.':'Completaste todo lo previsto.']:
   x.left?['late','⚠ No cabe todo','Faltan '+longTime(x.left)+' de hueco antes del examen.']:
   x.margin<0?['late','⚠ Muy justo','Contando el día de hoy y tu ritmo, faltarían '+longTime(-x.margin)+'.']:
   ['ok','✓ Llegas',(x.need?'Te quedan '+longTime(x.need)+' de esta asignatura. ':'Nada pendiente. ')+'Margen: '+longTime(x.margin)+' libres antes del examen.']
  return '<div class=verdict><div><b>'+esc(s.name)+'</b><small>'+label(s.end.slice(0,10))+' · '+s.end.slice(11,16)+'</small></div><div><span class="pill '+style+'">'+name+'</span></div><span>'+text+'</span></div>'
 }).join('')+'<small>El margen descuenta también los exámenes anteriores. '+(sum(estado.p.log.map(l=>l.m))>=180?'Tu ritmo real: cada hora del plan te lleva '+longTime(Math.round(60*pace))+'.':'Con 3 h registradas, el cálculo tendrá en cuenta tu ritmo real.')+'</small></section>'
 const meter=(name,list)=>{
  const all=sum(list.map(t=>t.m)),ready=sum(list.map(t=>t.done)),percent=all?Math.floor(100*ready/all+1e-6):0
  return '<div class=meter><span>'+esc(name)+'</span><progress aria-label="'+esc(name)+'" max=100 value="'+percent+'"></progress><b>'+percent+' %</b><small>'+h(ready)+' de '+h(all)+'</small></div>'
 }
 html+='<section><h3>Avance por asignatura</h3>'+estado.p.subjects.map((s,i)=>{
  const own=estado.result.tasks.filter(t=>t.s===i)
  return own.length?'<details class=topics><summary>'+meter(s.name,own)+'</summary><div class=topicList>'+[...new Set(own.map(t=>t.topic))].map(topic=>meter(topic,own.filter(t=>t.topic===topic))).join('')+'</div></details>':''
 }).join('')+'</section>'
 return html
}
// Se llama una vez desde main.js.
export function iniciarEstadisticas(){
 estado.statsRange='short'
}
