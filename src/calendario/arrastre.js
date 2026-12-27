import {save} from '../almacenamiento/biblioteca'
import {estado} from '../estado'
import {overlaps} from '../modelo/series'
import {clock} from '../modelo/utiles'
import {commitSeries,slot} from '../pantallas/huecos'

export function openSlot(i){
 slot(i)
 editor.querySelector('.formActions').insertAdjacentHTML('beforebegin','<button class=danger type=button onclick="removeSlot('+i+')">Eliminar franja</button>')
}
export function newTime(d,e,first){
 let a=first+Math.floor(e.offsetY*60/estado.hourHeight/15)*15
 let b=Math.min(a+60,1439,...estado.p.slots.filter(x=>x[0]===d&&x[1]>a).map(x=>x[1]))
 slot(undefined,d,a)
 editor.querySelectorAll('input')[2].value=clock(b)
}
export function proposal(original,mode,d,anchor,cursor,offset,first,last){
 let a,b
 if(mode==='month')return [d,original[1],original[2]]
 if(mode==='move'){
  let duration=original[2]-original[1]
  a=Math.max(first,Math.min(last-duration,Math.round((cursor-offset)/15)*15))
  b=a+duration
 }else if(mode==='resize'){
  a=original[1]
  b=Math.min(last,Math.max(a+15,Math.round(cursor/15)*15))
 }else{
  a=Math.max(first,Math.floor(Math.min(anchor,cursor)/15)*15)
  b=Math.min(last,Math.max(a+15,Math.ceil(Math.max(anchor,cursor)/15)*15))
 }
 return [d,a,b]
}
export function clearPreview(){
 estado.drag.ghost?.remove()
 estado.drag.target?.classList.remove('preview','conflict')
 estado.drag.value=null
}
export function updatePreview(e){
 const g=estado.drag
 if(!g||g.id!==e.pointerId)return
 if(!g.active){
  if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<5)return
  g.active=true
  g.cell.setPointerCapture(e.pointerId)
  document.body.classList.add('dragging')
  g.item?.classList.add('origin')
 }
 clearPreview()
 const target=document.elementFromPoint(e.clientX,e.clientY)?.closest(estado.monthly?'.datecell':'.lane')
 if(!target)return
 const cell=['create','resize'].includes(g.mode)?g.cell:target
 const y=(e.clientY-cell.getBoundingClientRect().top)*60/estado.hourHeight+g.first
 const value=proposal(g.original,g.mode,cell.dataset.date,g.anchor,y,g.offset,g.first,1439)
 const bad=overlaps(estado.p.slots,g.index,value)
 g.target=cell
 if(!bad)g.value=value
 if(estado.monthly){
  cell.classList.add(bad?'conflict':'preview')
 }else{
  const ghost=document.createElement('div')
  ghost.className='ghost'+(bad?' invalid':'')
  ghost.style.top=(value[1]-g.first)*estado.hourHeight/60+'px'
  ghost.style.height=(value[2]-value[1])*estado.hourHeight/60+'px'
  ghost.textContent=(bad?'× ':'')+clock(value[1])+' – '+clock(value[2])
  cell.append(ghost)
  g.ghost=ghost
 }
}
export function endDrag(commit){
 const g=estado.drag
 if(!g)return
 const value=g.value
 clearPreview()
 estado.drag=null
 if(!g.active)return
 document.body.classList.remove('dragging')
 g.item?.classList.remove('origin')
 if(g.cell.hasPointerCapture(g.id))g.cell.releasePointerCapture(g.id)
 const suppress=e=>{e.preventDefault();e.stopImmediatePropagation()}
 document.addEventListener('click',suppress,{once:true,capture:true})
 setTimeout(()=>document.removeEventListener('click',suppress,true),0)
 if(!commit||!value){
  message.textContent='Cambio cancelado. Elige un espacio libre dentro del calendario.'
  return
 }
 const agenda=view.querySelector('.agenda')
 const top=agenda.scrollTop,left=agenda.scrollLeft
 if(g.original?.[3]){commitSeries(g.index,value,g.original[4],false);return}
 if(g.index<0)estado.p.slots.push(value)
 else estado.p.slots[g.index]=value
 save()
 const next=view.querySelector('.agenda')
 next.scrollTop=top
 next.scrollLeft=left
}
// Se llama una vez desde main.js.
export function iniciarArrastre(){
 estado.drag=null
view.addEventListener('pointerdown',e=>{
 if(estado.tab!==1||e.button!==0||!e.isPrimary||estado.drag)return
 const item=e.target.closest('.event')
 const cell=e.target.closest('.lane,.datecell')
 if(!cell||estado.monthly&&!item||(!item&&e.pointerType==='touch'))return
 const index=item?Number(item.dataset.index):-1
 const original=estado.p.slots[index]
 const mode=estado.monthly?'month':!item?'create':e.target.closest('.grip')?'resize':'move'
 const first=Number(cell.dataset.first||0)
 const anchor=(e.clientY-cell.getBoundingClientRect().top)*60/estado.hourHeight+first
 estado.drag={id:e.pointerId,x:e.clientX,y:e.clientY,cell,item,index,original,mode,first,anchor,offset:original?anchor-original[1]:0}
})
document.addEventListener('pointermove',updatePreview)
document.addEventListener('pointerup',e=>{
 if(estado.drag?.id===e.pointerId){
  if(estado.drag.active)updatePreview(e)
  endDrag(true)
 }
})
document.addEventListener('pointercancel',e=>{if(estado.drag?.id===e.pointerId)endDrag(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')endDrag(false)})
window.addEventListener('blur',()=>endDrag(false))
}
