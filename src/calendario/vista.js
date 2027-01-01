import {todayISO} from './fechas'
import {estado} from '../estado'
import {calendarActivities} from '../intercambio/exportar-ics'
import {btn} from '../interfaz/dialogo'
import {clock,day,esc,h,label} from '../modelo/utiles'
import {render} from '../pantallas/principal'
import {realMinutes} from '../seguimiento/tiempo'

export function switchCalendar(mode,date=estado.cursor){
 estado.calendarMode=mode
 estado.cursor=date
 render()
}
export function moveCalendar(n){
 if(estado.calendarMode==='month'){
 const start=estado.cursor.slice(0,8)+'01'
 let nextMonth=day(start,n<0?-1:32).slice(0,8)+'01'
 estado.cursor=day(nextMonth,Math.min(Number(estado.cursor.slice(8))-1,Number(day(day(nextMonth,32).slice(0,8)+'01',-1).slice(8))-1))
 }else estado.cursor=day(estado.cursor,n*(estado.calendarMode==='three'?3:7))
 render()
}
export function inspectEntry(index,logged,selected){
 const missed=logged==='missed'
 if(missed)logged=false
 const list=missed?'missedEvents':'events'
 const item=logged?estado.result.loggedEvents[index]:estado.result[list][index]
 const taskFor=id=>estado.p.tasks.find(t=>t.id===id)
 const subject=item.s
 editor.innerHTML='<h2>'+esc(estado.p.subjects[subject].name)+'</h2><p>'+label(item.d)+' · '+clock(item.a)+' – '+clock(item.b)+(missed?' · Sin marcar':'')+'</p>'+
 (logged?item.parts.map(x=>'<p>✓ '+esc(taskFor(x.id).topic)+' · '+estado.types[taskFor(x.id).type]+' · '+h(x.m)+' completadas · '+h(realMinutes(estado.p.log[x.index]))+' reales</p>').join(''):
 calendarActivities([item]).map(part=>'<p class="'+(part.a===selected?'selectedActivity':'')+'">'+clock(part.a)+' – '+clock(part.b)+' · '+esc(taskFor(part.id).topic)+' · '+(taskFor(part.id).type===1?'Teoría':estado.types[taskFor(part.id).type])+' · '+(part.b-part.a)+' min</p>').join(''))+
 '<hr>'+btn('Cerrar','popup.close()')+' '+btn('Ver día','popup.close();switchCalendar(&quot;queue&quot;,&quot;'+item.d+'&quot;)')+(logged?' '+btn('Corregir registro','popup.close();correctLog('+index+')'):actions(index,list,item,missed))
 editor.onsubmit=e=>e.preventDefault()
 popup.showModal()
}
function actions(index,list,item,missed){
 const call=name=>'popup.close();'+name+'('+index+',&quot;'+list+'&quot;)'
 return (item.d<=todayISO()?' '+btn('Hecha',call('quickDone'))+' <button type=button class=manualTool onclick="'+call('studyInstead')+'">Hice otra cosa</button>':'')+' '+btn('Registrar avance',call('finish'))+(missed?'':' '+btn('Saltar','popup.close();skipBlock('+index+')'))
}
// Se llama una vez desde main.js.
export function iniciarVista(){
 estado.calendarMode='queue'
 estado.cursor=estado.p.start
}
