import type {Plan} from '../modelo/tipos'
import {mins,sum} from '../modelo/utiles'
import {auditSchedule,studyPeriods} from './auditoria'
import {buildSchedule} from './construir'
import {free} from './franjas'
import {planFirst} from './optimizar'
import {waitsFor} from './prioridad'
import {topicPriority} from './repasos'

// Share of each subject's total work that ends up done or scheduled.
export function coverageOf(p: Plan,tasks){
 return p.subjects.map((_,i)=>{
  const own=tasks.filter(t=>t.s===i),total=sum(own.map(t=>t.m))
  return {total,covered:total-sum(own.map(t=>t.left))}
 })
}
export const share=c=>c.total?c.covered/c.total:1
// Largest equal share every exam can reach. Exams limited by an early deadline
// are fixed first, so later exams can still use the time that remains.
export function fairQuotas(p: Plan,start){
 const windows=free({...p,start,slots:studyPeriods(p).periods.filter(([d])=>d>=start)}).filter(f=>f.b-f.a>=p.min)
 const until=e=>sum(windows.map(f=>f.d<e.slice(0,10)?f.b-f.a:f.d===e.slice(0,10)?Math.max(0,Math.min(f.b,mins(e.slice(11)))-f.a):0))
 const done=p.subjects.map((_,i)=>sum(p.tasks.filter(t=>t.s===i).map(t=>(t.credit||0)+sum(p.log.filter(l=>l.id===t.id).map(l=>l.m)))))
 const total=p.subjects.map((_,i)=>sum(p.tasks.filter(t=>t.s===i).map(t=>t.m)))
 const ends=[...new Set<any>(p.subjects.map(s=>s.end))].sort(),available=new Map<any,any>(ends.map(e=>[e,until(e)]))
 const quotas=p.subjects.map(()=>null)
 const amount=(i,f)=>quotas[i]??Math.max(0,Math.min(1,f)*total[i]-done[i])
 const broken=f=>ends.find(e=>sum(p.subjects.map((s,i)=>s.end<=e?amount(i,f):0))>available.get(e)+1e-6)
 while(quotas.includes(null)){
  let lo=0,hi=1,limit=broken(1)
  if(limit)for(let k=0;k<30;k++){
   const mid=(lo+hi)/2,e=broken(mid)
   if(e){hi=mid;limit=e}else lo=mid
  }
  const open=p.subjects.map((_,i)=>i).filter(i=>quotas[i]===null)
  const fixed=limit?open.filter(i=>p.subjects[i].end<=limit):open
  for(const i of fixed.length?fixed:open)quotas[i]=amount(i,limit?lo:1)
 }
 return quotas
}
// Keep the first topics of each subject until its quota runs out. Columns that
// must be completed first are kept for every topic before anything else.
export function trimPlan(p: Plan,quotas){
 const rank=topicPriority(p.tasks),minimum=p.activityMin??15,kept=new Map<any,any>()
 p.subjects.forEach((_,s)=>{
  let room=quotas[s]
  const waits=waitsFor(p,s),stage=t=>waits(t.type).length
  for(const t of p.tasks.filter(t=>t.s===s).sort((a,b)=>stage(a)-stage(b)||rank(a)-rank(b)||Number(a.type===4)-Number(b.type===4)||a.type-b.type)){
   const done=(t.credit||0)+sum(p.log.filter(l=>l.id===t.id).map(l=>l.m)),left=t.m-done
   let cut=Math.min(left,room)
   // Reviews are spaced as a set, so keep all of a topic's reviews or none.
   if(t.type===4&&!kept.has(t.id)){
    const set=p.tasks.filter(x=>x.type===4&&x.s===s&&rank(x)===rank(t))
    const rest=sum(set.map(x=>kept.has(x.id)?0:x.m-(x.credit||0)-sum(p.log.filter(l=>l.id===x.id).map(l=>l.m))))
    if(rest>room)room=cut=0
   }
   if(cut<left)cut=t.type===4||cut<minimum?0:Math.min(cut,left-minimum)
   if(cut<left)room=0
   else room-=cut
   if(cut>0&&(cut===left||cut>=minimum))kept.set(t.id,done+cut)
   else if(done)kept.set(t.id,done)
  }
 })
 return {...p,tasks:p.tasks.filter(t=>kept.has(t.id)).map(t=>({...t,m:kept.get(t.id)}))}
}
// Schedule equal shares first, then offer any gap left to the remaining work.
export function spreadPlan(p: Plan,today,full){
 const quotas=fairQuotas(p,full.planningStart)
 const doneOf=t=>(t.credit||0)+sum(p.log.filter(l=>l.id===t.id).map(l=>l.m))
 const levels=c=>c.map(share).map(v=>Math.round(v*50)).sort((a,b)=>a-b)
 let best=full,bestScore=[...levels(full.coverage),sum(full.coverage.map(c=>c.covered))]
 const first=planFirst(trimPlan(p,quotas.map(q=>Math.floor(q/15+1e-6)*15)),today)
 const start=full.planningStart,slots=studyPeriods(p).periods.filter(([d])=>d>=start)
 const target=Math.max(p.min,p.continuousMin||90)
 // Filling the gaps needs one pass per limit, not another full search.
 for(const cap of [target,target+60]){
  const log=[...p.log]
  for(const b of first.blocks){
   let a=b.a
   for(const part of b.parts){log.push({id:part.id,d:b.d,a,b:a+part.m,m:part.m});a+=part.m}
  }
  const rest=buildSchedule({...p,start,slots,log},'deadline',p.subjects.map(()=>cap))
  const tasks=rest.tasks.map(t=>({...t,done:doneOf(t)}))
  const coverage=coverageOf(p,tasks)
  const score=[...levels(coverage),sum(coverage.map(c=>c.covered))]
  const change=score.findIndex((v,i)=>v!==bestScore[i])
  if(change<0||score[change]<bestScore[change])continue
  const blocks=[...first.blocks,...rest.blocks].sort((a,b)=>a.d.localeCompare(b.d)||a.a-b.a)
  const critical=auditSchedule(p,blocks)
  if(critical.some(x=>!x.includes(' · Faltan ')))continue
  const used=new Map<any,any>(p.log.map(l=>[l.d,0]))
  for(const x of [...p.log,...blocks])used.set(x.d,(used.get(x.d)||0)+x.b-x.a)
  const pending=sum(tasks.map(t=>t.left)),dailyLimit=Math.max(0,...used.values())
  best={...first,tasks,blocks,coverage,critical,dailyLimit,dailySteps:[{limit:dailyLimit,pending}],spread:true,
   warnings:[...full.warnings.filter(w=>w.startsWith('Déficit')),...rest.warnings.filter(w=>!w.startsWith('Déficit'))]}
  bestScore=score
 }
 return best
}
