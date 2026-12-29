import {save} from './biblioteca'
import {estado} from '../estado'
import {notify} from '../interfaz/avisos'
import {budgetRow,refreshBudget} from '../pantallas/presupuesto'

export function snapshot(){
 return {data:JSON.stringify(estado.p),tab:estado.tab,focusDay:estado.focusDay,cursor:estado.cursor}
}
export function resetHistory(){
 estado.planHistory={past:[],future:[],current:snapshot()}
}
export function recordChange(){
 const history=estado.planHistory
 const next=snapshot()
 if(next.data===history.current.data&&!history.current.rows)return
 history.past.push({...history.current,tab:estado.tab,focusDay:estado.focusDay,cursor:estado.cursor})
 if(history.past.length>80)history.past.shift()
 history.future=[]
 history.current=next
}
export function captureBudget(){
 if(estado.tab!==2)return
 const rows=Array.from(view.querySelectorAll('tr[data-subject]'),row=>({
  s:row.dataset.subject,topic:row.dataset.original,values:Array.from(row.querySelectorAll('input,select'),input=>input.type==='checkbox'?input.checked:input.value)
 }))
 const history=estado.planHistory
 const counts=Array.from(view.querySelectorAll('.subjectReviews'),x=>x.value)
 const first=Array.from(view.querySelectorAll('.subjectFirst input'),x=>x.checked)
 const next={...snapshot(),rows,counts,first}
 if(JSON.stringify(rows)===JSON.stringify(history.current.rows)&&JSON.stringify(counts)===JSON.stringify(history.current.counts)&&JSON.stringify(first)===JSON.stringify(history.current.first))return
 history.past.push({...history.current,tab:estado.tab,focusDay:estado.focusDay,cursor:estado.cursor})
 if(history.past.length>80)history.past.shift()
 history.future=[]
 history.current=next
 modeHint.classList.add('unsaved')
 modeHint.textContent='Cambios sin guardar · Guarda el presupuesto antes de cerrar la página.'
}
export function restorePlan(redo){
 const history=estado.planHistory
 const source=redo?history.future:history.past
 if(!source.length)return
 const state=source.pop()
 const target=redo?history.past:history.future
 target.push({...history.current,tab:history.current.rows?2:estado.tab,focusDay:estado.focusDay,cursor:estado.cursor})
 history.current=state
 estado.p=JSON.parse(state.data)
 estado.tab=state.tab
 estado.focusDay=state.focusDay
 estado.cursor=state.cursor
 save(false)
 if(state.rows){
  view.querySelectorAll('.subjectReviews').forEach((x,i)=>x.value=state.counts[i])
  view.querySelectorAll('.subjectFirst input').forEach((x,i)=>x.checked=state.first[i])
  view.querySelectorAll('tbody[id^=budget]').forEach(body=>body.innerHTML='')
  for(const row of state.rows){
   const body=view.querySelector('#budget'+row.s)
   body.insertAdjacentHTML('beforeend',budgetRow(+row.s,row.topic,estado.result.tasks.filter(t=>t.s===+row.s)))
   const fields=body.lastElementChild.querySelectorAll('input,select')
   fields.forEach((input,i)=>{if(input.type==='checkbox')input.checked=row.values[i];else input.value=row.values[i]})
  }
  refreshBudget()
 }
 notify(redo?'Cambio rehecho':'Cambio deshecho')
 if(!message.textContent.includes('No se pudo guardar'))message.textContent=(redo?'Cambio rehecho':'Cambio deshecho')+' · '+message.textContent.replace(/^(Cambio rehecho|Cambio deshecho) · /,'')
}
// Se llama una vez desde main.js.
export function iniciarHistorial(){
document.addEventListener('keydown',e=>{
 if(workspace.hidden||loading.open||!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||popup.open||estado.drag||estado.zoomDrag)return
 const key=e.key.toLowerCase()
 if(key!=='z'&&key!=='y')return
 if(e.target.matches('input,textarea,select,[contenteditable=true]')&&!e.target.closest('tr[data-subject]'))return
 e.preventDefault()
 restorePlan(key==='y'||e.shiftKey)
})
document.addEventListener('click',event=>{
 if(!event.target.closest('.files'))document.querySelector('.files').open=false
})
}
