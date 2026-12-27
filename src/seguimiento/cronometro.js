import {estado} from '../estado'
import {render} from '../pantallas/principal'
import {finishBlock} from './registro'

// The running session lives outside the plan and survives a page reload.
export function readTimer(){
 try{
  const t=JSON.parse(localStorage.estudioTimer||'null')
  return t&&Array.isArray(t.parts)&&Number.isFinite(t.acc)?t:null
 }catch{return null}
}
export function writeTimer(t){
 try{
  if(t)localStorage.estudioTimer=JSON.stringify(t)
  else delete localStorage.estudioTimer
 }catch{}
 if(!t)document.title=pageTitle
}
export const pageTitle=document.title
export const timerMs=t=>t.acc+(t.since?Math.max(0,Date.now()-t.since):0)
export const timerText=t=>{const n=Math.floor(timerMs(t)/1000);return (n>=3600?Math.floor(n/3600)+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
export function startTimer(i){
 const b=estado.result.events[i]
 if(readTimer()&&!confirm('Ya hay un cronómetro en marcha. ¿Descartarlo y empezar otro?'))return
 writeTimer({plan:estado.activeId,d:b.d,a:b.a,b:b.b,s:b.s,parts:b.parts.map(({id,m})=>({id,m})),topics:b.topics,since:Date.now(),acc:0})
 render()
}
export function toggleTimer(){
 const t=readTimer()
 if(!t)return render()
 t.acc=timerMs(t)
 t.since=t.since?null:Date.now()
 writeTimer(t)
 render()
}
export function stopTimer(){
 const t=readTimer()
 if(!t)return render()
 const spent=Math.max(1,Math.round(timerMs(t)/60000))
 finishBlock(t,Math.min(spent,t.b-t.a),spent,()=>writeTimer(null))
}
export function dropTimer(){
 if(!confirm('¿Descartar el tiempo del cronómetro?'))return
 writeTimer(null)
 render()
}
// Se llama una vez desde main.js.
export function iniciarCronometro(){
setInterval(()=>{
 const t=readTimer()
 if(!t||t.plan!==estado.activeId||workspace.hidden){if(document.title!==pageTitle)document.title=pageTitle;return}
 document.title=timerText(t)+' · Compás'
 const face=document.getElementById('timerClock')
 if(face)face.textContent=timerText(t)
},1000)
}
