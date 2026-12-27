import {save} from '../almacenamiento/biblioteca'
import {estado} from '../estado'
import {btn,field,form,num} from '../interfaz/dialogo'
import {changeSeries,occurrences} from '../modelo/series'
import {clock,day,label,mins} from '../modelo/utiles'

export function commitSeries(i,value,rule,changed){
 const original=estado.p.slots[i]
 const apply=scope=>{
  try{
   estado.p.slots=changeSeries(estado.p.slots,i,value,scope,rule,changed)
   popup.close()
   save()
   return true
  }catch(error){alert(error.message);return false}
 }
 if(!original?.[3])return apply('one')
 const series=estado.p.slots.filter(x=>x[3]===original[3])
 const future=series.filter(x=>x[0]>=original[0])
 editor.innerHTML='<h2>'+(value?'Aplicar cambios':'Cancelar franjas')+'</h2><p>'+label(original[0])+' · '+clock(original[1])+' – '+clock(original[2])+'</p><small>El trabajo registrado se conserva.'+(changed?' La nueva regla comienza en la primera fecha del grupo elegido. Para una sola franja se aplicará únicamente el horario.':'')+'</small>'
 for(const [key,name] of [['one','Solo esta franja'],['future','Esta y las siguientes ('+future.length+')'],['all','Toda la serie desde el inicio ('+series.length+')']]){
  let button=document.createElement('button')
  button.type='button'
  button.className='scope'
  button.textContent=name
  button.onclick=()=>apply(key)
  editor.append(button)
 }
 editor.insertAdjacentHTML('beforeend',btn('Cancelar','popup.close()'))
 editor.onsubmit=e=>e.preventDefault()
 if(!popup.open)popup.showModal()
 return false
}
export function slot(i,dateHint=estado.p.start,begin=540){
 const [d,a,b,id,rule]=estado.p.slots[i]||[dateHint,begin,Math.min(begin+60,1439)]
 const group=id?estado.p.slots.filter(x=>x[3]===id):[]
 const names=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom']
 const selected=rule?.days||[0,1,2,3,4,5,6]
 const body=field('Día',d,'date')+field('Desde',clock(a),'time')+field('Hasta',clock(b===1440?0:b),'time')+
 '<fieldset><legend>Repetición</legend><label><input id=repeatBox type=checkbox '+(id?'checked':'')+'> Repetir esta franja</label><div id=repeatPanel>'+
 '<label>Frecuencia <select id=frequency><option value=daily>A diario (todos los días)</option><option value=custom>Personalizado</option></select></label>'+
 '<div class=repeatDays>'+names.map((n,k)=>'<button type=button aria-pressed="'+selected.includes(k)+'">'+n+'</button>').join('')+'</div>'+
 '<select id=repeatMode><option value=until>Hasta una fecha incluida</option><option value=days>Durante un número de días</option><option value=count>Número de apariciones</option></select>'+
 '<label id=repeatLimit></label><small id=repeatPreview></small></div></fieldset><small>Usa 00:00 como hora de fin para terminar a medianoche. Las horas realizadas se conservan.</small>'
 form('Disponibilidad',body,([date,x,y])=>{
  let next=readRule()
  let changed=!id||dirty
  if(changed&&next&&!next.days.length){alert('Selecciona al menos un día.');return false}
  commitSeries(i,[date,mins(x),mins(y)||1440],next,changed)
  return false
 })
 let dirty=false
 const box=editor.querySelector('#repeatBox'),panel=editor.querySelector('#repeatPanel'),mode=editor.querySelector('#repeatMode'),limit=editor.querySelector('#repeatLimit'),preview=editor.querySelector('#repeatPreview')
 const buttons=Array.from(panel.querySelectorAll('button'))
 const frequency=panel.querySelector('#frequency')
 const weekButtons=panel.querySelector('.repeatDays')
 frequency.value=selected.length===7?'daily':'custom'
 weekButtons.hidden=frequency.value==='daily'
 frequency.onchange=()=>{
  dirty=true
  weekButtons.hidden=frequency.value==='daily'
  buttons.forEach(b=>b.setAttribute('aria-pressed','true'))
  refresh()
 }
 const dateInput=editor.querySelector('input')
 mode.value=rule?.mode||'until'
 function readRule(){
  return box.checked?{days:buttons.flatMap((b,k)=>b.getAttribute('aria-pressed')==='true'?[k]:[]),mode:mode.value,value:limit.querySelector('input').value}:null
 }
 function refresh(){
  panel.hidden=!box.checked
  limit.querySelector('input').disabled=!box.checked
  if(!box.checked)return
  try{
   const dates=id&&!dirty?group.map(x=>x[0]).sort():occurrences(dateInput.value,readRule())
   preview.textContent=dates.length+' franjas · '+dates[0]+' → '+dates.at(-1)+(id&&dirty?' (desde la fecha elegida)':'')
  }catch(error){preview.textContent=error.message}
 }
 function setLimit(){
  let v=rule?.mode===mode.value?rule.value:null
  limit.innerHTML=mode.value==='until'?field('Último día',v||day(d,28),'date'):mode.value==='days'?'Días naturales, contando el inicial '+num(v||28):'Total, incluida la primera aparición '+num(v||4)
  limit.querySelector('input').oninput=()=>{dirty=true;refresh()}
  refresh()
 }
 buttons.forEach(button=>button.onclick=()=>{
  button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'))
  dirty=true;refresh()
 })
 box.onchange=()=>{dirty=true;refresh()}
 mode.onchange=()=>{dirty=true;setLimit()}
 dateInput.onchange=()=>{

  refresh()
 }
 setLimit()
}
export function removeSlot(i){
 if(estado.p.slots[i][3])return commitSeries(i,null)
 if(confirm('¿Cancelar esta franja y redistribuir lo pendiente?')){popup.close();estado.p.slots.splice(i,1);save()}
}
