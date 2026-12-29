import type {Plan} from '../modelo/tipos'
import {day,distance,mins,sum} from '../modelo/utiles'
import {auditSchedule,dayBudget,loadScore,studyPeriods} from './auditoria'
import {buildSchedule} from './construir'
import {activityPairs} from './franjas'
import {interleave} from './intercalado'
import {coverageOf,fairQuotas,share,spreadPlan} from './recortes'
import {intervals} from './repasos'
import {mixedSchedule} from './mezcla'
import {stillValid,todayKept} from './hoy'

export function plan(p: Plan,today=new Date().toLocaleDateString('sv-SE'),options:{mix?:boolean}={}){
 if(!todayKept(p,today))return planDays(p,today,options)
 // Today stays as it was: its sessions count as done and only later days change.
 const kept=stillValid(p,p.hoy.blocks)
 const assumed=kept.flatMap(b=>{
  let a=b.a
  return b.parts.map(part=>({id:part.id,d:b.d,a,b:a+=part.m,m:part.m}))
 })
 const result=planDays({...p,log:[...p.log,...assumed],slots:p.slots.filter(s=>s[0]!==today)},today,options)
 result.blocks=[...kept,...result.blocks].sort((a,b)=>a.d.localeCompare(b.d)||a.a-b.a)
 result.tasks=result.tasks.map(t=>({...t,done:(t.credit||0)+sum(p.log.filter(l=>l.id===t.id).map(l=>l.m))}))
 result.critical=auditSchedule(p,result.blocks)
 result.breaks=studyPeriods(p).breaks.filter(x=>x.d>=result.planningStart)
 return result
}
function planDays(p: Plan,today: string,{mix=true}={}){
 const full=planFirst(p,today,mix)
 full.coverage=coverageOf(p,full.tasks)
 const active=p.subjects.map((s,i)=>i).filter(i=>full.coverage[i].total&&p.subjects[i].end.slice(0,10)>=full.planningStart)
 if(active.length<2||!full.tasks.some(t=>t.left))return full
 const quotas=fairQuotas(p,full.planningStart)
 const reach=i=>{
  const done=sum(p.tasks.filter(t=>t.s===i).map(t=>(t.credit||0)+sum(p.log.filter(l=>l.id===t.id).map(l=>l.m))))
  return (done+quotas[i])/full.coverage[i].total
 }
 // Offer the choice only if sharing clearly helps the exam left furthest behind.
 full.canSpread=Math.min(...active.map(reach))>Math.min(...active.map(i=>share(full.coverage[i])))+0.05
 if(!full.canSpread||p.shortage!=='spread')return full
 return {...spreadPlan(p,today,full),canSpread:true}
}
export function planFirst(p: Plan,today=new Date().toLocaleDateString('sv-SE'),mix=true){
 const {periods,breaks}=studyPeriods(p)
 const start=p.start>today?p.start:today
 const input={...p,start,slots:periods.filter(([d])=>d>=start)}
 const {minimum,maximum,logged}=dayBudget(input)
 const target=Math.max(p.min,p.continuousMin||90)
 const attempts=[]
 let result,bestScore
 for(let cap=minimum;;cap+=30){
  const full=cap>=maximum
  // Try the subject staircase with at most one extra step per subject first.
  // The final pass can use all the time and all subject steps.
  const trial=optimize(full?input:{...input,dailyCap:cap,logged,runCeiling:target+30})
  const pending=sum(trial.tasks.map(t=>t.left))
  const score=[sum(trial.tasks.filter(t=>t.type!==4).map(t=>t.left)),pending,loadScore(trial,logged,minimum,target)]
  const compare=bestScore&&score.findIndex((v,i)=>v!==bestScore[i])
  const hadSolution=bestScore?.[1]===0
  attempts.push({limit:Math.min(cap,maximum),pending})
  if(!result||compare>=0&&score[compare]<bestScore[compare]){
   result=trial
   result.dailyLimit=Math.min(cap,maximum)
   bestScore=score
  }
  // Compare one adjacent step if the first complete plan needs longer runs.
  if(full||hadSolution||(!pending&&!continuousExcess(trial.blocks,target)))break
 }
 // If it all fits only with long runs, look for a plan that mixes subjects.
 const excess=continuousExcess(result.blocks,target)
 // plan.mix=false keeps the previous behaviour; the comparison tests use it.
 if(mix&&p.mix!==false&&excess&&p.subjects.length>1&&!result.tasks.some(t=>t.left)){
  const mixed=mixedSchedule({...input,dailyCap:result.dailyLimit,logged})
  if(mixed&&mixed.excess<excess&&!auditSchedule(p,mixed.blocks).length)Object.assign(result,mixed,{mixed:true})
 }
 result.dailySteps=attempts
 result.planningStart=start
 result.breaks=breaks
 result.critical=auditSchedule(p,result.blocks)
 return result
}
// Grow the suffix of the current exam prefix: C, B C, A B C, A B C...
export function* staircase(order,initial,maxima){
 const caps=initial.slice()
 yield caps.slice()
 for(let width=1;order.some(i=>caps[i]<maxima[i]);width++){
  for(let k=Math.max(0,order.length-width);k<order.length;k++){
   const i=order[k]
   if(caps[i]>=maxima[i])continue
   caps[i]+=30
   yield caps.slice()
  }
 }
}
// Compare study across all periods of a day. Reviews have their own deadlines.
export function dayRepeats(p: Plan,result){
 const subjects=new Map<any,any>(result.tasks.filter(t=>t.type!==4).map(t=>[t.id,t.s]))
 const days=new Map<any,any>()
 for(const [d,a,b] of p.slots){
  const current=new Set<any>()
  for(const l of p.log)if(l.d===d&&l.a<b&&l.b>a&&subjects.has(l.id))current.add(subjects.get(l.id))
  for(const block of result.blocks)if(block.d===d&&block.a<b&&block.b>a&&!block.review)current.add(block.s)
  if(!current.size)continue
  if(!days.has(d))days.set(d,{seen:new Set<any>(),repeated:0})
  const day=days.get(d)
  const repeats=[...current].filter(s=>day.seen.has(s)).length
  day.repeated+=repeats+Number(repeats===current.size)
  if(current.size>1&&current.size===day.previous?.length&&[...current].every((s,i)=>s===day.previous[i]))day.repeated++
  day.previous=[...current]
  for(const s of current)day.seen.add(s)
 }
 return days
}
// Lower scores go first. All subjects compete, including those with later exams.
// Compare a longer planning horizon with a more deadline-sensitive alternative.
export function dailyBalance(p: Plan){
 const first=p.tasks.map(t=>p.subjects[t.s].end.slice(0,10)).sort()[0]
 return {until:first?day(first,-intervals(p)[0]):p.start,delay:0.2,pace:3,memory:0.1}
}
export function studyWeights(p: Plan,tasks,held,d,futureMinutes,blocks,byId,target,policy){
 const recent=p.subjects.map(()=>0),yesterday=day(d,-1),prior=day(d,-2)
 for(const b of blocks)if(b.d===yesterday||b.d===prior)recent[b.s]+=(b.b-b.a)*(b.d===yesterday?1:0.5)
 for(const l of p.log)if((l.d===yesterday||l.d===prior)&&byId.has(l.id))recent[byId.get(l.id).s]+=(l.b-l.a)*(l.d===yesterday?1:0.5)
 const gaps=p.subjects.map(()=>0),pending=p.subjects.map(()=>0)
 for(const t of tasks)if(t.left){
  if(!held.has(t.id))pending[t.s]+=t.left
  if(t.type===4)gaps[t.s]=Math.max(gaps[t.s],t.finalReview?1:t.gap)
 }
 return p.subjects.map((s,i)=>{
  const days=Math.max(1,distance(d,s.end.slice(0,10))-gaps[i]+1)
  const pace=pending[i]/Math.max(target,futureMinutes[i]+target)
  // As the review window opens, increase the cost of deferring nearer exams.
  // Keep the workload and recent study terms active through the last exam.
  const deadline=policy.until&&d>=policy.until?2.5*distance(d,s.end.slice(0,10)):0
  return recent[i]*policy.memory+target*(deadline+policy.delay*days-policy.pace*pace)
 })
}
export function continuousExcess(blocks,target){
 let previous,run=0,total=0
 for(const b of blocks){
  if(previous?.s!==b.s||previous.d!==b.d||previous.b!==b.a)run=0
  const m=b.b-b.a
  total+=Math.max(0,run+m-target)-Math.max(0,run-target)
  run+=m
  previous=b
 }
 return total
}
export function balanceDays(p: Plan,result,target){
 let best=interleave(p,result,target)
 if(p.subjects.length<2||result.tasks.some(t=>t.left))return best
 const daily=new Map<any,any>()
 const rotation=result.rotation||{dates:new Set<any>(),turn:target}
 let days=dayRepeats(p,best)
 const cost=map=>sum([...map.values()].map(day=>day.repeated))
 // Rebuild with the same staircase limits so dependencies and reviews move together.
 for(const d of [...days.keys()].filter(d=>days.get(d).repeated).slice(0,16)){
  if(!days.get(d)?.repeated)continue
  for(const mode of ['all','one']){
   daily.set(d,mode)
   const trial=buildSchedule(p,result.strategy,result.limits,new Set<any>(),{...rotation,daily})
   if(!trial.tasks.some(t=>t.left)){
    interleave(p,trial,target)
    const next=dayRepeats(p,trial)
    if(cost(next)<cost(days)&&continuousExcess(trial.blocks,target)<=continuousExcess(best.blocks,target)&&!auditSchedule(p,trial.blocks).length){
     best={...result,...trial}
     days=next
     break
    }
   }
   daily.delete(d)
  }
 }
 return best
}
export function optimize(p: Plan){
 const target=Math.max(p.min,p.continuousMin||90)
 const order=[...new Set<any>(p.tasks.map(t=>t.s))].sort((a,b)=>p.subjects[a].end.localeCompare(p.subjects[b].end)||a-b)
 const maxima=p.subjects.map(s=>p.slots.reduce((max,[d,a,b])=>{
  const date=s.end.slice(0,10)
  return d>date?max:Math.min(p.runCeiling||1440,Math.max(max,(d===date?Math.min(b,mins(s.end.slice(11))):b)-a))
 },0))
 let caps=p.subjects.map(()=>target)
 const stages=[]
 // Other subjects can fill gaps between runs even when a prefix alone cannot.
 const baseline=order.length>1?fitExams(p,[caps],false):null
 if(baseline&&!baseline.tasks.some(t=>t.left)){
  baseline.stages=stages
  return balanceDays(p,baseline,target)
 }
 for(let n=1;n<=Math.max(1,order.length);n++){
  const prefix=order.slice(0,n)
  const final=n>=order.length
  // Keep the full availability, exam exclusions and logs at every stage.
  const input=final?p:{...p,activeSubjects:new Set<any>(prefix)}
  const result=fitExams(input,staircase(prefix,caps,maxima),final,final?baseline:null)
  caps=result.limits
  stages.push({subject:prefix.at(-1),limits:caps,pending:sum(result.tasks.map(t=>t.left)),attempts:result.attempts})
  if(final){
   result.stages=stages
   return balanceDays(p,result,target)
  }
 }
}
export function fitExams(p: Plan,steps,final,baseline=null){
 const target=Math.max(p.min,p.continuousMin||90)
 const score=r=>{
  let pending=0,core=0
  for(const t of r.tasks){
   pending+=t.left
   if(t.type!==4)core+=t.left
  }
  const excess=continuousExcess(r.blocks,target)
  const days=new Map<any,any>()
  for(const b of r.blocks){
   if(!days.has(b.d))days.set(b.d,new Map<any,any>())
   const totals=days.get(b.d)
   totals.set(b.s,(totals.get(b.s)||0)+b.b-b.a)
  }
  const concentration=sum([...days.values()].map(t=>Math.max(...t.values())))
  return [core,pending,excess,concentration]
 }
 let best=baseline,bestScore=baseline&&score(baseline),attempts=0
 for(const caps of steps){
  attempts++
  let constrained=false
  const raised=caps.some(m=>m>target)
  for(const early of (raised?[true,'examWeek','deadline']:[false,true])){
   function consider(candidate){
    constrained||=candidate.constrained
    const values=score(candidate)
    const change=bestScore&&values.findIndex((v,i)=>v!==bestScore[i])
    if(!best||change>=0&&values[change]<bestScore[change]){
     best=candidate
     best.strategy=early
     bestScore=values
     best.limits=caps
     best.limit=Math.max(target,...caps)
    }
   }
   if(!raised&&early===false&&p.subjects.length>1){
    consider(buildSchedule(p,early,caps,new Set<any>(),{dates:new Set<any>(),turn:target,balance:{...dailyBalance(p),until:null}}))
   }
   consider(buildSchedule(p,early,caps))
   if(final&&early===true&&p.subjects.length>1){
    consider(buildSchedule(p,early,caps,new Set<any>(),{dates:new Set<any>(),turn:target,balance:dailyBalance(p)}))
   }
   if(final&&early==='deadline'&&p.subjects.length>1){
    const pair=activityPairs(p).get(1)
    const turn=pair?Math.max(p.min,Math.min(target,pair.lead+pair.follow)):target
    const opening=new Set<any>([...new Set<any>(p.slots.map(slot=>slot[0]))].sort().slice(0,3))
    if(bestScore[1])consider(buildSchedule(p,early,caps,new Set<any>(),{dates:opening,turn}))
    const balance=dailyBalance(p)
    consider(buildSchedule(p,early,caps,new Set<any>(),{dates:opening,turn,balance}))
    if(bestScore[1])consider(buildSchedule(p,early,caps,new Set<any>(),{dates:opening,turn,balance:{...balance,until:null}}))
    if(bestScore[1])continue
    if(!bestScore[2])break
    // A single change can displace work onto the next day. Also compare
    // groups of three busy days without increasing any staircase limit.
    const candidates=[...new Set<any>(best.blocks.filter(b=>b.b-b.a>target).map(b=>b.d))].slice(0,16)
    const seed=best.rotation
    for(let i=0;i+2<candidates.length;i++){
     const dates=new Set<any>([...(seed?.dates||[]),...candidates.slice(i,i+3)])
     consider(buildSchedule(p,early,caps,new Set<any>(),{dates,turn,balance:seed?.balance}))
    }
    for(const d of candidates){
     const dates=new Set<any>(best.rotation?.dates)
     if(dates.has(d))continue
     dates.add(d)
     consider(buildSchedule(p,early,caps,new Set<any>(),{dates,turn,balance:best.rotation?.balance}))
    }
   }
   if(!bestScore[1])break
  }
  if(!bestScore[1]||!constrained)break
 }
 best.attempts=attempts
 return best
}
// Only a subject's own unfinished work can make that subject urgent.
// Reserved reviews already occupy their own slots.
export function subjectPressure(tasks,held,futureMinutes){
 const remaining=futureMinutes.map(()=>0)
 for(const t of tasks)if(!held.has(t.id))remaining[t.s]+=t.left
 return remaining.map((m,i)=>Math.max(0,m-futureMinutes[i]))
}
