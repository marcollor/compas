import type {Plan} from '../modelo/tipos'
import {mins,sum} from '../modelo/utiles'
import {examCuts} from './franjas'

// Lo que depende del propio día: si cambia, las sesiones de hoy se recalculan.
export function todaySignature(p: Plan,today: string){
 const slots=p.slots.filter(s=>s[0]===today).map(([,a,b])=>[a,b]).sort((x,y)=>x[0]-y[0]||x[1]-y[1])
 return JSON.stringify([slots,p.periodMin??null,p.breakMin??null,p.min])
}
// plan.fijarHoy=false mantiene el comportamiento anterior; lo usa la prueba de comparación.
export function todayKept(p: Plan,today: string){
 return p.fijarHoy!==false&&p.hoy?.d===today&&Array.isArray(p.hoy.blocks)&&p.hoy.sig===todaySignature(p,today)
}
// Las sesiones ya calculadas que siguen teniendo sentido con el plan actual:
// se quita lo registrado, saltado, tapado por un examen o borrado del presupuesto.
export function stillValid(p: Plan,blocks){
 const tasks=new Map<any,any>(p.tasks.map(t=>[t.id,t]))
 const used=new Map<any,number>(p.tasks.map(t=>[t.id,(t.credit||0)+sum(p.log.filter(l=>l.id===t.id).map(l=>l.m))]))
 const out=[]
 for(const block of blocks){
  const busy=[...p.log.filter(l=>l.d===block.d),...(p.skips||[]).filter(x=>x.d===block.d),...examCuts(p,block.d)]
  let a=block.a,run
  for(const part of block.parts){
   const start=a,end=a+part.m,task=tasks.get(part.id)
   a=end
   if(!task||!p.subjects[task.s])continue
   const exam=p.subjects[task.s].end
   if(block.d>exam.slice(0,10)||block.d===exam.slice(0,10)&&end>mins(exam.slice(11)))continue
   if(busy.some(x=>x.a<end&&x.b>start))continue
   const m=Math.min(part.m,task.m-used.get(task.id))
   if(m<=0)continue
   used.set(task.id,used.get(task.id)+m)
   if(!run||run.b!==start||run.s!==task.s){
    run={...block,a:start,b:start,s:task.s,parts:[]}
    out.push(run)
   }
   run.parts.push({id:part.id,m})
   run.b=start+m
  }
 }
 return out
}
