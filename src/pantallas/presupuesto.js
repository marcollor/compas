import {save} from '../almacenamiento/biblioteca'
import {captureBudget} from '../almacenamiento/historial'
import {todayISO} from '../calendario/fechas'
import {estado} from '../estado'
import {btn} from '../interfaz/dialogo'
import {budgetTypes} from '../modelo/plan'
import {esc,h,sum} from '../modelo/utiles'
import {finishWizard} from './asistente'
import {channel,WAIT} from '../planificador/segundo-plano'
import {firstColumns} from '../planificador/prioridad'
import {intervals,reviewLength} from '../planificador/repasos'

const draftCalc=channel()
export const cancelPreview=()=>draftCalc.cancel()
export function loggedMinutes(t){return sum(estado.p.log.filter(l=>l.id===t.id).map(l=>l.m))}
export function subjectReviewPicker(s,i){
 const selection=s.legacyCounts?'legacy':String(s.reviewCount||0)
 const options=[['0','General ('+intervals(estado.p).length+')'],...Array.from({length:20},(_,k)=>[String(k+1),String(k+1)])]
 if(s.legacyCounts)options.unshift(['legacy','Conservar anteriores'])
 return '<label class=subjectRule>Repasos de la asignatura <select class=subjectReviews id="reviews'+i+'" aria-label="Repasos de '+esc(s.name)+'">'+options.map(([value,name])=>'<option value="'+value+'" '+(selection===value?'selected':'')+'>'+name+'</option>').join('')+'</select></label>'
}
export function subjectFirstPicker(i){
 const marked=firstColumns(estado.p,i)
 return '<fieldset class=subjectFirst data-subject-first="'+i+'"><legend>Completar antes de seguir</legend>'+
  budgetTypes(estado.p).filter(type=>type!==4).map(type=>'<label><input type=checkbox value="'+type+'" '+(marked.includes(type)?'checked':'')+'> '+estado.types[type]+'</label>').join('')+
  '<small>Primero se hacen las columnas marcadas de todos los temas. Los repasos siguen en su fecha.</small></fieldset>'
}
export function draftSubjects(){
 return estado.p.subjects.map((subject,i)=>{
  const box=view.querySelector('[data-subject-first="'+i+'"]')
  if(!box)return subject
  const {first,...rest}=subject
  const marked=Array.from(box.querySelectorAll('input:checked'),input=>+input.value)
  return marked.length?{...rest,first:marked}:rest
 })
}
export function applyCounts(){
 estado.p.subjects=draftSubjects()
 view.querySelectorAll('.subjectReviews').forEach((input,i)=>{
  if(input.value==='legacy')return
  delete estado.p.subjects[i].legacyCounts
  if(+input.value)estado.p.subjects[i].reviewCount=+input.value
  else delete estado.p.subjects[i].reviewCount
 })
}
export function stepReview(input,sign){
 const value=Number(input.value||input.placeholder)
 const next=(sign>0?Math.floor(value/5)+1:Math.ceil(value/5)-1)*5
 input.value=Math.min(1440,Math.max(5,next))
 input.dispatchEvent(new Event('input',{bubbles:true}))
}
export function reviewBudget(row){
 const input=row.querySelector('.topicMinutes')
 const s=Number(row.dataset.subject)
 const selection=view.querySelector('#reviews'+s).value
 const existing=estado.p.tasks.filter(t=>t.type===4&&t.s===s&&t.topic===row.dataset.original)
 const override=selection==='legacy'?(existing[0]?.customReviews?existing[0].reviewCount:0):Number(selection)
 const count=override||intervals(estado.p).length
 const active=row.querySelector('input').value.trim()||Array.from(row.querySelectorAll('input[type=number][data-minutes]')).some(x=>Number(x.value))
 const fixed=existing.filter(t=>t.credit||loggedMinutes(t))
 const duration=+input.value||reviewLength(estado.p)
 const m=active?sum(fixed.map(t=>t.m))+Math.max(0,count-fixed.length)*duration:0
 row.querySelector('input[type=hidden][data-minutes]').value=m/60
 row.querySelector('.reviewTotal').dataset.count=count
 row.querySelector('.reviewTotal').textContent=count+' ×'
 return {enabled:!!override,requested:count,duration,input}
}
export function budgetRow(s,topic='',list=[]){
 const group=list.filter(t=>t.topic===topic)
 const done=sum(group.map(t=>t.done))
 const cells=budgetTypes(estado.p).map(type=>{
  const name=estado.types[type]
  const items=group.filter(t=>t.type===type)
  const minutes=sum(items.map(t=>t.m))

  const floor=sum(items.map(loggedMinutes))
  const completed=sum(items.map(t=>t.done))
  const hours=m=>m?+(m/60).toFixed(4):''
  const hidden=''
  if(type===4){
   const count=estado.p.subjects[s].reviewCount||(items[0]?.customReviews?items[0].reviewCount:intervals(estado.p).length)
   return '<td data-label="Repaso"><div class=reviewLine><small class=reviewTotal data-count="'+count+'">'+count+' ×</small><button type=button aria-label="Restar 5 minutos de repaso" onclick="stepReview(this.nextElementSibling,-1)">−</button><input type=number min=5 max=1440 step=5 class=topicMinutes aria-label="Minutos por repaso" title="Minutos por repaso. Vacío usa la duración general." placeholder="'+reviewLength(estado.p)+'" value="'+esc(items[0]?.topicMinutes||'')+'"><button type=button aria-label="Sumar 5 minutos de repaso" onclick="stepReview(this.previousElementSibling,1)">+</button><small>min</small><input type=hidden data-floor="'+floor+'" data-minutes="'+minutes+'" value="'+hours(minutes)+'"></div><label><input type=number min=0 step=0.25 data-credit="'+floor+'" aria-label="Hecho · Repaso" value="'+hours(completed)+'" placeholder="0"></label></td>'
  }
  return '<td data-label="'+name+'"><label'+hidden+'><input aria-label="'+name+'" type=number min=0 step=0.25 data-floor="'+floor+'" data-minutes="'+minutes+'" value="'+hours(minutes)+'" placeholder="0"></label><label'+hidden+'><input type=number min=0 step=0.25 data-credit="'+floor+'" aria-label="Hecho · '+name+'" value="'+hours(completed)+'" placeholder="0"></label></td>'
 }).join('')
 return '<tr data-subject="'+s+'" data-original="'+esc(topic)+'"><td class=dragCell><button type=button class=topicGrip aria-label="Mover tema" title="Arrastra para reordenar o usa Alt + ↑ / ↓"><svg width="16" height="22" aria-hidden="true" fill="currentColor" viewBox="0 0 16 22"><circle cx="5" cy="5" r="1.7"/><circle cx="11" cy="5" r="1.7"/><circle cx="5" cy="11" r="1.7"/><circle cx="11" cy="11" r="1.7"/><circle cx="5" cy="17" r="1.7"/><circle cx="11" cy="17" r="1.7"/></svg></button></td><td><input aria-label="Tema" placeholder="Tema" value="'+esc(topic)+'" '+(done?'readonly':'')+'></td><td class=budgetLabels><div>Reserva</div><div>Hecho</div></td>'+cells+'<td data-label="Total"><div class=rowTotal>'+h(sum(group.map(t=>t.m)))+'</div><div class=rowDone>'+h(done)+'</div></td><td>'+(done?'🔒':btn('×','this.closest(&quot;tr&quot;).remove();captureBudget();refreshBudget()'))+'</td></tr>'
}
export function moveTopic(row,target,after){
 if(!target||target===row||target.parentElement!==row.parentElement)return
 const before=after?target.nextElementSibling:target
 if(row===before||row.nextElementSibling===before)return
 row.parentElement.insertBefore(row,before)
 captureBudget()
 refreshBudget()
 row.querySelector('.topicGrip').focus({preventScroll:true})
}
export function endTopicDrag(commit){
 if(!estado.topicDrag)return
 const {row,target,after,handle,id}=estado.topicDrag
 estado.topicDrag=null
 target?.classList.remove('insertBefore','insertAfter')
 row.classList.remove('movingTopic')
 document.body.classList.remove('sortingTopic')
 if(handle.hasPointerCapture(id))handle.releasePointerCapture(id)
 if(commit)moveTopic(row,target,after)
}
export function appendBudgetRow(s){
 const body=view.querySelector('#budget'+s)
 body.insertAdjacentHTML('beforeend',budgetRow(s))
 captureBudget()
 refreshBudget()
 body.lastElementChild.querySelector('input').focus()
}
export function readMinutes(input){
 if(input.validity.badInput||+input.value<0)throw Error('Revisa las horas introducidas.')
 const m=Math.round(Number(input.value)*60)
 if(m<Number(input.dataset.floor))throw Error('El presupuesto debe cubrir el tiempo ya completado.')
 if(+input.value>0&&!m)throw Error('Introduce al menos un minuto por actividad.')
 return m
}
export function generateQueue(preview=false){
 if(!preview)captureBudget()
 const rows=view.querySelectorAll('tr[data-subject]')
 const tasks=[],seen=new Set()
 let id=Math.max(-1,...estado.p.tasks.map(t=>t.id))+1
 try{
 for(const row of rows){
  const {enabled,requested,duration,input:durationInput}=reviewBudget(row)
  if(durationInput.validity.badInput||!durationInput.validity.valid&&durationInput.value!==durationInput.defaultValue)throw Error('Indica de 5 a 1440 minutos por repaso en pasos de 5.')
  const topicMinutes=Number(durationInput.value)||undefined
  const name=row.querySelector('input')
  const fields=Array.from(row.querySelectorAll('[data-minutes]'))
  const credits=Array.from(row.querySelectorAll('[data-credit]'))
  const topic=name.value.trim(),s=Number(row.dataset.subject)
  const columns=budgetTypes(estado.p)
  const amounts=fields.map((x,k)=>columns[k]===4?Math.round(Number(x.value)*60):readMinutes(x))
  if(!topic&&!sum(amounts.filter((_,k)=>columns[k]!==4))&&!topicMinutes&&!credits.some(x=>x.value))continue
  if(!topic||!sum(amounts.filter((_,k)=>columns[k]!==4))&&!row.dataset.original)throw Error('Cada tema necesita un nombre y tiempo de estudio en al menos una actividad.')
  const key=s+'|'+topic.toLowerCase()
  if(seen.has(key))throw Error('Tema repetido: '+topic)
  seen.add(key)
  fields.forEach((input,k)=>{
   const type=columns[k]
   const previous=estado.p.tasks.filter(t=>t.s===s&&t.topic===row.dataset.original&&t.type===type)
   let left=amounts[k]

   let credit=Math.round(+credits[k].value*60)
   if(credits[k].validity.badInput||credit<Number(input.dataset.floor)||credit>left)throw Error(topic+' · '+estado.types[type]+': el tiempo hecho debe cubrir lo registrado y no superar el presupuesto.')
   const wasDone=sum(previous.map(t=>loggedMinutes(t)+(t.credit||0)))
   if(previous.length&&left===Number(input.dataset.minutes)&&credit===wasDone&&(type!==4||topicMinutes===previous[0].topicMinutes&&enabled===!!previous[0].customReviews&&requested===(previous[0].reviewCount??intervals(estado.p).length))){
    tasks.push(...previous.map(t=>({...t,topic})))
    return
   }

   const recorded=previous.filter(t=>loggedMinutes(t)||type===4&&t.credit)
   if(type===4&&requested<recorded.length)throw Error('Ya hay más repasos registrados que los solicitados.')
   credit-=sum(recorded.map(loggedMinutes))
   const count=type===4?requested:1
   const ordered=[...recorded,...previous.filter(t=>!recorded.includes(t))]
   for(let j=0;j<count;j++){
    const old=ordered[j],fixed=old?loggedMinutes(old):0
    const reserved=sum(recorded.slice(j+1).map(loggedMinutes))
    const m=type===4?(recorded.includes(old)?old.m:duration):Math.max(fixed,Math.min(left-reserved,Math.ceil(left/(count-j))))
    if(!m)continue
    const manual=Math.min(credit,m-fixed)
    tasks.push({id:old?.id??id++,topic,s,type,m,gap:0,...(type===4&&topicMinutes?{topicMinutes}:{}),customReviews:type===4&&enabled,reviewCount:type===4?requested:undefined,credit:manual,creditDate:manual?(old?.credit===manual?old.creditDate:todayISO()):null})
    credit-=manual
    left-=m
   }
  })
 }
 if(estado.p.log.some(l=>!tasks.some(t=>t.id===l.id)))throw Error('Se debe conservar el trabajo registrado.')
 }catch(err){if(!preview)alert(err.message);return}
 if(preview)return tasks
 if(estado.wizard&&!tasks.length)return alert("Añade al menos un tema con horas de estudio.")
 applyCounts()
 estado.p.tasks=tasks
 if(estado.wizard)return finishWizard()
 estado.tab=3
 save()
 hurry()
}
export function drawSummary(total,pending,scheduled,busy=false){
 summaryBar.innerHTML=[['Horas previstas',total],['Completadas',total-pending],['Pendientes',pending],['Sin programar',scheduled===null?null:pending-scheduled]]
  .map(([name,minutes])=>'<div><small>'+name+'</small><b class="'+(name==='Sin programar' && minutes>0?'pending':'')+'"'+(name==='Sin programar'&&busy?' data-calc':'')+'>'+(minutes===null?'—':h(minutes))+'</b></div>').join('')

}
export function refreshBudget(){
 if(estado.tab!==2)return
 let total=0,done=0
 const minutes=input=>Math.max(0,Math.round((Number(input.value)||0)*60))
 estado.p.subjects.forEach((s,i)=>{
  let subtotal=0
  for(const row of view.querySelectorAll('#budget'+i+' tr[data-subject]')){
   reviewBudget(row)
   const reserved=sum(Array.from(row.querySelectorAll('[data-minutes]'),minutes))
   const completed=sum(Array.from(row.querySelectorAll('[data-credit]'),minutes))
   row.querySelector('.rowTotal').textContent=h(reserved)
   row.querySelector('.rowDone').textContent=h(completed)
   subtotal+=reserved
   done+=completed
  }
  view.querySelector('#budgetSum'+i).textContent=h(subtotal)
  total+=subtotal
 })
 drawSummary(total,Math.max(0,total-done),null,true)
 workspace.classList.add('recalc')
 const show=scheduled=>{
  workspace.classList.toggle('recalc',!!estado.result.stale)
  if(estado.tab===2)drawSummary(total,Math.max(0,total-done),scheduled,!!estado.result.stale&&scheduled===null)
 }
 draftCalc.start('preview',WAIT,()=>{
  if(estado.tab!==2)return
  const draft=generateQueue(true)
  if(!draft)return
  return {p:JSON.parse(JSON.stringify({...estado.p,subjects:draftSubjects(),tasks:draft})),today:todayISO(),options:{mix:false}}
 },(error,calculated)=>{
  draftCalc.clear()
  show(calculated?sum(calculated.blocks.map(b=>b.b-b.a)):null)
 })
}
export function leaveBudget(){
 if(estado.tab!==2||!estado.planHistory.current.rows)return true
 const draft=generateQueue(true)
 if(!draft){
  if(!confirm('Hay temas incompletos o con horas incorrectas. ¿Descartar los cambios del presupuesto? Pulsa Cancelar para seguir editando.'))return false
 }else{applyCounts();estado.p.tasks=draft}
 save()
 return true
}
// Se llama una vez desde main.js.
export function iniciarPresupuesto(){
 estado.topicDrag=null
view.addEventListener('keydown',e=>{
 if(!e.altKey||!e.target.closest('.topicGrip')||!['ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault()
 const row=e.target.closest('tr')
 const down=e.key==='ArrowDown'
 moveTopic(row,down?row.nextElementSibling:row.previousElementSibling,down)
})
view.addEventListener('pointerdown',e=>{
 const handle=e.target.closest('.topicGrip')
 if(!handle||e.button!==0||!e.isPrimary||estado.topicDrag)return
 const row=handle.closest('tr')
 estado.topicDrag={row,handle,id:e.pointerId}
 handle.setPointerCapture(e.pointerId)
 row.classList.add('movingTopic')
 document.body.classList.add('sortingTopic')
})
view.addEventListener('pointermove',e=>{
 if(estado.topicDrag?.id!==e.pointerId)return
 const g=estado.topicDrag
 g.target?.classList.remove('insertBefore','insertAfter')
 const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('tr[data-subject]')
 g.target=null
 if(!target||target===g.row||target.parentElement!==g.row.parentElement)return
 const rect=target.getBoundingClientRect()
 g.target=target
 g.after=e.clientY>=rect.top+rect.height/2
 target.classList.add(g.after?'insertAfter':'insertBefore')
})
view.addEventListener('pointerup',e=>{if(estado.topicDrag?.id===e.pointerId)endTopicDrag(true)})
view.addEventListener('lostpointercapture',e=>{if(estado.topicDrag?.id===e.pointerId)endTopicDrag(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')endTopicDrag(false)})
window.addEventListener('blur',()=>endTopicDrag(false))
view.addEventListener('keydown',e=>{
 const field=e.target
 if(field.matches('.topicMinutes')&&['ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault()
  stepReview(field,e.key==='ArrowUp'?1:-1)
  return
 }
 if(!field.matches('.budget input[type=number][data-floor],.budget input[type=number][data-credit]'))return
 if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return
 e.preventDefault()
 const delta=e.key==='ArrowUp'?0.25:-0.25
 field.value=Number(Math.max(0,Number(field.value)+delta).toFixed(4))
 field.dispatchEvent(new Event('input',{bubbles:true}))
 captureBudget()
})
view.addEventListener('input',e=>{
 if(!e.target.closest('tr[data-subject],.subjectReviews,.subjectFirst'))return
 refreshBudget()
 captureBudget()
})
window.addEventListener('beforeunload',event=>{
 if(estado.tab===2&&estado.planHistory.current.rows){event.preventDefault();event.returnValue=''}
})
}
