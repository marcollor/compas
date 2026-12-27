import {estado} from '../estado'
import {clock} from '../modelo/utiles'

export function timeRuler(first,last){
 return '<div class=times ondblclick="resetScale()" title="Arrastra para cambiar la escala. Doble clic para volver al 100 %.">'+Array.from({length:last-first},(_,i)=>'<div>'+clock((first+i)*60)+'</div>').join('')+'</div>'
}
export function entryLines(hours,height){
 return Math.max(1,Math.floor((hours*height-2)/15))
}
export function scaleWeek(height,anchor){
 const ruler=view.querySelector('.times')
 if(!ruler)return
 const grid=ruler.closest('.cal'),agenda=grid.parentElement
 const previous=estado.tab===3?estado.calendarHeight:estado.hourHeight
 const position=(anchor-ruler.getBoundingClientRect().top)/previous
 const next=Math.max(18,Math.min(180,Math.round(height)))
 if(previous===next)return
 grid.style.setProperty('--hour',next+'px')
 if(estado.tab===3){
  estado.calendarHeight=next
  for(const entry of grid.querySelectorAll('.lane .entry')){
   const lines=entryLines(Number(entry.style.getPropertyValue('--length')),next)
   entry.style.setProperty('--lines',lines)
   entry.querySelector('.initials').hidden=lines!==1
   entry.querySelector('.entryTime').hidden=lines<4
  }
 }else{
  estado.hourHeight=next
  view.querySelector('#scaleText').textContent=Math.round(next/60*100)+' %'
 }
 agenda.scrollTop+=ruler.getBoundingClientRect().top+position*next-anchor
}
export function rememberScale(){
 try{
  if(estado.tab===3)localStorage.estudioCalendarZoom=estado.calendarHeight
  else localStorage.estudioZoom=estado.hourHeight
 }catch{}
}
export function resetScale(){
 scaleWeek(estado.tab===3?90:60,view.querySelector('.agenda').getBoundingClientRect().top+70)
 rememberScale()
}
// Se llama una vez desde main.js.
export function iniciarEscala(){
 estado.hourHeight=60
 estado.calendarHeight=90
 estado.zoomDrag=null
try{estado.hourHeight=Math.max(18,Math.min(180,Number(localStorage.estudioZoom)||60))}catch{}
try{estado.calendarHeight=Math.max(18,Math.min(180,Number(localStorage.estudioCalendarZoom)||90))}catch{}
view.addEventListener('pointerdown',e=>{
 const ruler=e.target.closest('.times')
 if(!ruler||e.button!==0||!e.isPrimary||estado.drag)return
 e.preventDefault()
 estado.zoomDrag={id:e.pointerId,y:e.clientY,h:estado.tab===3?estado.calendarHeight:estado.hourHeight}
 ruler.setPointerCapture(e.pointerId)
 ruler.classList.add('scaling')
})
view.addEventListener('pointermove',e=>{
 if(estado.zoomDrag?.id===e.pointerId)scaleWeek(estado.zoomDrag.h+(e.clientY-estado.zoomDrag.y)*0.45,estado.zoomDrag.y)
})
view.addEventListener('lostpointercapture',e=>{
 if(estado.zoomDrag?.id!==e.pointerId)return
 estado.zoomDrag=null
 e.target.classList.remove('scaling')
 rememberScale()
})
}
