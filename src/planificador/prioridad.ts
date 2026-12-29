import type {Plan} from '../modelo/tipos'

// Columnas que una asignatura debe completar en todos sus temas antes de seguir.
// Se guardan en subject.first como tipos de actividad; el repaso no se puede marcar.
export function firstColumns(p: Plan,s): number[]{
 const list=p.subjects[s]?.first
 if(!Array.isArray(list))return []
 return [...new Set<number>(list.filter(t=>Number.isInteger(t)&&(t===1||t===2||t>=5&&t-5<(p.extra||[]).length)))].sort((a,b)=>a-b)
}
function previousColumns(p: Plan,type){
 if(type===1)return []
 if(type===2)return [1]
 const rule=p.extraRules?.[type-5]
 if(rule?.after==='column')return [rule.source]
 if(rule?.after==='free')return []
 return rule?.after==='theory'?[1]:[1,2]
}
// Devuelve qué columnas completas tiene que esperar cada columna de la asignatura.
export function waitsFor(p: Plan,s){
 const marked=firstColumns(p,s)
 // Una columna marcada no puede adelantarse a lo que ella misma necesita.
 const needed=new Set<number>(marked)
 for(const type of needed)for(const source of previousColumns(p,type))needed.add(source)
 return (type: number)=>type===4?[]:needed.has(type)?marked.filter(m=>m<type):marked
}
