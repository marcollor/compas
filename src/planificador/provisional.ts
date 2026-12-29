import type {Plan} from '../modelo/tipos'
import {sum} from '../modelo/utiles'
import {stillValid} from './hoy'

// Lo que se puede mostrar mientras se calcula: el último resultado, puesto al
// día con lo que no necesita planificar (presupuesto, registros y borrados).
export function provisional(p: Plan,last,start: string){
 const before=new Map<any,any>((last?.tasks||[]).map(t=>[t.id,t]))
 const tasks=p.tasks.map(t=>{
  const done=(t.credit||0)+sum(p.log.filter(l=>l.id===t.id).map(l=>l.m))
  return {...t,done,left:Math.max(0,Math.min(before.get(t.id)?.left??0,t.m-done))}
 })
 const sameExams=last?.coverage?.length===p.subjects.length
 return {
  ...last,
  tasks,
  blocks:stillValid(p,(last?.blocks||[]).filter(b=>b.d>=start)),
  warnings:last?.warnings||[],
  critical:last?.critical||[],
  breaks:last?.breaks||[],
  planningStart:start,
  canSpread:!!last?.canSpread&&sameExams,
  stale:true,
  empty:!last
 }
}
