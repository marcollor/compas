import {estado} from '../estado'
import {btn} from '../interfaz/dialogo'
import {leaveBudget} from '../pantallas/presupuesto'
import {render} from '../pantallas/principal'

export function backupMarks(){try{return JSON.parse(localStorage.estudioCopias||'{}')||{}}catch{return {}}}
export function markBackup(time,snooze=false){
 const marks=backupMarks()
 marks[estado.activeId]={...marks[estado.activeId],...(snooze?{later:time}:{time,later:0})}
 try{localStorage.estudioCopias=JSON.stringify(marks)}catch{}
}
export function snoozeBackup(){
 markBackup(Date.now()+3*86400000,true)
 render()
}
export function backupNotice(){
 const {time=0,later=0}=backupMarks()[estado.activeId]||{},days=Math.floor((Date.now()-time)/86400000)
 if(!estado.p.tasks.length||Date.now()<later||time&&days<7)return ''
 return '<section class=notice><span>'+(time?'Hace '+days+' días que no guardas una copia.':'Todavía no has guardado una copia de este plan.')+' Los datos solo están en este navegador.</span>'+btn('Exportar copia','backup()')+btn('Más tarde','snoozeBackup()')+'</section>'
}
export function backup(){
 if(!leaveBudget())return
 markBackup(Date.now())
 let a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(estado.p)],{type:'application/json'}))
 a.download='estudio.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 if(estado.tab===4)render()
}
