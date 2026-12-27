import {estado} from '../estado'
import {day} from '../modelo/utiles'
import {render} from '../pantallas/principal'

export function changeSpan(n){
 estado.monthly=n===0
 if(n)estado.spanDays=n
 render()
}
export function spanButton(n,title,mode){
 const selected=mode?estado.calendarMode===mode:estado.monthly?n===0:n===estado.spanDays
 const action=mode?"switchCalendar('"+mode+"')":'changeSpan('+n+')'

 return '<button type=button title="'+title+'" aria-label="'+title+'" aria-pressed="'+selected+'" class="'+(selected?'on':'')+'" onclick="'+action+'">'+title+'</button>'
}
export const todayISO=()=>new Date().toLocaleDateString('sv-SE')
export const monday=d=>day(d,-((new Date(d+'T12:00').getDay()+6)%7))
export function shiftDate(n){
 estado.focusDay=estado.monthly?day(estado.focusDay.slice(0,8)+'01',n<0?-1:32):day(estado.focusDay,n*estado.spanDays)
 if(estado.monthly)estado.focusDay=estado.focusDay.slice(0,8)+'01'
 render()
}
// Se llama una vez desde main.js.
export function iniciarFechas(){
 estado.focusDay=estado.p.start
 estado.monthly=false
 estado.spanDays=window.innerWidth<=720?3:7
}
