import {estado} from '../estado'

export function paintToday(color){
 estado.todayColor=color
 const section=view.querySelector('.availability')
 const [r,g,b]=color.slice(1).match(/../g).map(v=>parseInt(v,16))
 section.style.setProperty('--mark',color)
 section.style.setProperty('--contrast',r*.299+g*.587+b*.114>145?'#10251e':'white')
 try{localStorage.estudioToday=color}catch{}
}
// Se llama una vez desde main.js.
export function iniciarColorHoy(){
 estado.todayColor='#145643'
try{if(/^#[a-f0-9]{6}$/i.test(localStorage.estudioToday))estado.todayColor=localStorage.estudioToday}catch{}
}
