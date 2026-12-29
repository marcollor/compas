import {estado} from '../estado'
import {form} from '../interfaz/dialogo'
import {standardTypes} from '../modelo/plan'
import {clock,day,esc,h,mins,sum} from '../modelo/utiles'
import {isFresh,upToDate} from '../pantallas/principal'
import {longTime,realMinutes} from '../seguimiento/tiempo'

export const subjectDot=i=>Array.from('🟢🔵🟠🟣🟡🔴🟤⚫⚪')[i%9]
// Details stay separate for progress tracking and the event description.
export function calendarActivities(blocks){
 const parts=[]
 for(const block of blocks){
  let a=block.a
  for(const {id,m} of block.parts){
   parts.push({id,a,b:a+m})
   a+=m
  }
 }
 return parts
}
export function calendarGroups(data,blocks){
 const tasks=new Map(data.tasks.map(t=>[t.id,t]))
 const names=[...standardTypes,...(data.extra||[])]
 names[1]='Teoría'
 const family=type=>{
  while(type>=5){
   const rule=data.extraRules?.[type-5]
   if(rule?.after!=='column'||!Number.isInteger(rule.source)||rule.source>=type)break
   type=rule.source
  }
  return type===2?1:type
 }
 const events=[]
 for(const block of blocks){
  let a=block.a
  for(const part of block.parts){
   const task=tasks.get(part.id),key=family(task.type)
   const b=a+(part.real??part.m)
   let item=events.at(-1)
   if(!item||item.d!==block.d||item.s!==block.s||item.b!==a||item.family!==key){
    item={d:block.d,s:block.s,a,b,parts:[],family:key,review:key===4}
    events.push(item)
   }
   const last=item.parts.at(-1)
   if(last?.id===part.id&&part.real==null)last.m+=part.m
   else item.parts.push({...part})
   item.b=b
   a=b
  }
 }
 for(const item of events){
  const list=item.parts.map(x=>tasks.get(x.id))
  item.topics=[...new Set(list.map(t=>t.topic))]
  item.activity=item.review&&item.topics.length>1?'Repaso de '+item.topics.length+' temas':
   [...new Set(list.map(t=>names[t.type]))].join(' + ')
 }
 return events
}
// Lo que se lleva a un calendario externo: lo usan el .ics y Google Calendar.
export function calendarEntries(data,blocks,study=true,exams=true,only=null){
 const entries=[]
 function event(id,d,a,b,name,description,tipo){entries.push({id,d,a,b,name,description,tipo})}
 if(study){
  const tasks=new Map(data.tasks.map(t=>[t.id,t]))
  const names=[...standardTypes,...(data.extra||[])]
  names[1]='Teoría'
  for(const item of calendarGroups(data,blocks)){
   const {d,s,a,b,topics,activity}=item
   if(only!==null&&s!==only)continue
   const prefix=subjectDot(s)+' '+data.subjects[s].name+' · '
   const title=prefix+activity+(topics.length===1?' · '+topics[0]:item.review?'':' · '+topics.length+' temas')
   const details=calendarActivities([item]).map(x=>{
    const t=tasks.get(x.id)
    return clock(x.a)+' – '+clock(x.b)+' · '+names[t.type]+' · '+t.topic+' · '+(x.b-x.a)+' min'
   }).join('\n')
   event('study-'+d+'-'+a+'-'+s,d,a,b,title,details)
  }
 }
 if(exams)data.subjects.forEach((s,i)=>{
  if(only!==null&&i!==only)return
  const a=mins(s.end.slice(11))
  event('exam-'+s.end.slice(0,10)+'-'+i,s.end.slice(0,10),a,a+(s.duration||60),subjectDot(i)+' Examen · '+s.name,'Duración: '+(s.duration||60)+' min','examen')
 })
 return entries
}
// Lo ya estudiado, con las horas apuntadas. Lo anotado sin hora (a = b) no se puede colocar.
export function doneEntries(data){
 const tasks=new Map(data.tasks.map(t=>[t.id,t]))
 const names=[...standardTypes,...(data.extra||[])]
 names[1]='Teoría'
 const logs=data.log.filter(l=>l.b>l.a&&tasks.has(l.id)).sort((x,y)=>x.d.localeCompare(y.d)||x.a-y.a)
 return calendarGroups(data,logs.map(l=>({d:l.d,a:l.a,b:l.b,s:tasks.get(l.id).s,parts:[{id:l.id,m:l.b-l.a}]}))).map(item=>{
  const {d,s,a,b,topics,activity}=item
  const real=sum(logs.filter(l=>l.d===d&&l.a>=a&&l.a<b).map(realMinutes))
  const details=calendarActivities([item]).map(x=>{
   const t=tasks.get(x.id)
   return clock(x.a)+' – '+clock(x.b%1440)+' · '+names[t.type]+' · '+t.topic+' · '+(x.b-x.a)+' min'
  })
  if(real!==b-a)details.push('Tiempo real: '+longTime(real))
  const name='✅ '+subjectDot(s)+' '+data.subjects[s].name+' · '+activity+(topics.length===1?' · '+topics[0]:item.review?'':' · '+topics.length+' temas')
  return {id:'done-'+d+'-'+a+'-'+s,d,a,b,name,description:details.join('\n'),tipo:'hecho'}
 })
}
export function calendarFile(data,blocks,study=true,exams=true,only=null){
 const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Estudio//Planificador ES//ES','CALSCALE:GREGORIAN']
 const clean=v=>String(v).replaceAll('\\','\\\\').replace(/\r\n?|\n/g,'\\n').replaceAll(',','\\,').replaceAll(';','\\;')
 function time(d,m){
  return day(d,Math.floor(m/1440)).replaceAll('-','')+'T'+clock(m%1440).replace(':','')+'00'
 }
 for(const {id,d,a,b,name,description} of calendarEntries(data,blocks,study,exams,only))
  lines.push('BEGIN:VEVENT','UID:'+id+'@estudio.local','DTSTAMP:'+stamp,'DTSTART:'+time(d,a),'DTEND:'+time(d,b),'SUMMARY:'+clean(name),'DESCRIPTION:'+clean(description),'END:VEVENT')
 lines.push('END:VCALENDAR')
 const encoder=new TextEncoder()
 return lines.map(line=>{
  let folded='',size=0
  for(const char of line){
   const bytes=encoder.encode(char).length
   if(size+bytes>75){folded+='\r\n ';size=1}
   folded+=char;size+=bytes
  }
  return folded
 }).join('\r\n')+'\r\n'
}
async function waitAndExport(){
 loading.showModal()
 try{await upToDate()}
 catch{return alert('No se pudo calcular el plan.')}
 finally{loading.close()}
 exportCalendar()
}
export function exportCalendar(){
 if(!isFresh())return waitAndExport()
 const blocks=estado.result.blocks
 const pending=sum(estado.result.tasks.map(t=>t.left))
 const entries=estado.p.subjects.map((s,i)=>'<div class=row style="margin:8px 0"><b style="margin-right:auto">'+subjectDot(i)+' '+esc(s.name)+'</b><button type=button data-index="'+i+'">↓ .ics</button></div>').join('')
 form('Exportar calendario',(estado.result.critical.length?'<p class=critical>Alerta crítica · El plan tiene incidencias. Revisa los avisos antes de importar el calendario.</p>':'')+'<label><input type=checkbox checked> Estudio pendiente ('+estado.result.events.length+' eventos)</label><label><input type=checkbox checked> Exámenes ('+estado.p.subjects.length+')</label>'+(pending?'<p class=warn>Sin fecha: '+h(pending)+'. Solo se exportan los bloques programados.</p>':'')+'<h3>Por asignatura</h3>'+entries+'<small>Se agrupan los repasos consecutivos de cada asignatura. La teoría y los ejercicios seguidos, o las columnas vinculadas, comparten evento con el horario de cada actividad. Horas locales. Para evitar duplicados, elige los archivos individuales o el archivo completo.</small>',()=>{download(null);return false})
 const all=editor.querySelector('button.on')
 all.textContent='Descargar todo (.ics)'
 const [study,exams]=editor.querySelectorAll('input')
 const buttons=editor.querySelectorAll('[data-index]')
 function refresh(){
  buttons.forEach((button,i)=>button.disabled=!exams.checked&&!(study.checked&&blocks.some(b=>b.s===i)))
  all.disabled=!(study.checked&&blocks.length||exams.checked&&estado.p.subjects.length)
 }
 function download(i){
  if(!isFresh()){
   popup.close();waitAndExport()
   return
  }
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([calendarFile(estado.p,blocks,study.checked,exams.checked,i)],{type:'text/calendar;charset=utf-8'}))
  const subject=i===null?'':(i+1)+'-'+estado.p.subjects[i].name.replace(/[\x00-\x1f<>:"/\\|?*]/g,'-').slice(0,90)+'-'
  link.download='Estudio-'+subject+estado.p.start+'.ics'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }
 buttons.forEach((button,i)=>button.onclick=()=>download(i))
 study.onchange=exams.onchange=refresh
 refresh()
 editor.querySelector('.formActions button').textContent='Cerrar'
}
