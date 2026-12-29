import type {Plan} from '../modelo/tipos'
import {clock,mins,sum} from '../modelo/utiles'
import {examCuts,free} from './franjas'
import {continuousExcess} from './optimizar'

export function studyPeriods(p: Plan){
 const limit=Number.isInteger(p.periodMin)&&p.periodMin>0?p.periodMin:180
 const pause=Number.isInteger(p.breakMin)&&p.breakMin>0?p.breakMin:10
 const periods=[],breaks=[]
 // Merge touching windows so that editing the availability cannot reset a timer.
 const spans=[]
 for(const [d,a,b] of [...p.slots].sort((x,y)=>x[0].localeCompare(y[0])||x[1]-y[1])){
  const last=spans.at(-1)
  if(last&&last[0]===d&&last[2]>=a)last[2]=Math.max(last[2],b)
  else spans.push([d,a,b])
 }
 for(const [d,start,end] of spans){
  for(let a=start;a<end;){
   let b=Math.min(end,a+limit)
   // Move the break slightly earlier if it would strand a short final session.
   const tail=end-b-pause
   if(tail>0&&tail<p.min&&end-pause-p.min-a>=p.min)b=end-pause-p.min
   periods.push([d,a,b])
   if(b<end)breaks.push({d,a:b,b:Math.min(end,b+pause)})
   a=b+pause
  }
 }
 return {periods,breaks}
}
export function auditSchedule(p: Plan,blocks){
 const issues=new Set<any>(),credited=new Map<any,any>(),byId=new Map<any,any>(p.tasks.map(t=>[t.id,t]))
 const {periods}=studyPeriods(p)
 const ranges=new Map<any,any>()
 for(const task of p.tasks){
  const exam=p.subjects[task.s].end
  const late=task.creditDate&&task.creditDate>exam.slice(0,10)
  credited.set(task.id,late?0:(task.credit||0))
 }
 const check=(d,a,b,s,parts,logged)=>{
  const subject=p.subjects[s],exam=subject.end
  const where=()=>subject.name+' · '+d+' · '+clock(a)+' – '+clock(b)
  let valid=true
  // Registered work already happened: changing the breaks cannot invalidate it.
  if(!Number.isInteger(a)||!Number.isInteger(b)||a>=b||d<p.start||
    !logged&&!parts[0]?.manual&&!periods.some(([date,l,r])=>date===d&&l<=a&&b<=r)||examCuts(p,d).some(c=>a<c.b&&b>c.a)){
   issues.add('Fuera de disponibilidad o durante una pausa o examen · '+where());valid=false
  }
  if(d>exam.slice(0,10)||d===exam.slice(0,10)&&b>mins(exam.slice(11))){
   issues.add('Fuera de plazo · '+where());valid=false
  }
  if(!ranges.has(d))ranges.set(d,[])
  const dayRanges=ranges.get(d)
  if(dayRanges.some(x=>x.a<b&&x.b>a)){issues.add('Hay sesiones solapadas · '+where());valid=false}
  dayRanges.push({a,b})
  if(!logged&&sum(parts.map(x=>x.m))!==b-a){issues.add('Duración incorrecta · '+where());valid=false}
  for(const part of parts){
   if(byId.get(part.id)?.s!==s||!(part.m>0)){issues.add('Actividad incorrecta · '+where());continue}
   if(valid)credited.set(part.id,credited.get(part.id)+part.m)
  }
 }
 for(const l of p.log)check(l.d,l.a,l.b,byId.get(l.id).s,[l],true)
 for(const b of blocks)check(b.d,b.a,b.b,b.s,b.parts,false)
 const missing=new Map<any,any>()
 for(const t of p.tasks){
  const m=t.m-credited.get(t.id)
  if(m>0)missing.set(t.s,(missing.get(t.s)||0)+m)
  if(m<0)issues.add('Se supera el presupuesto de '+p.subjects[t.s].name+' · '+t.topic)
 }
 for(const [s,m] of missing)issues.add(p.subjects[s].name+' · Faltan '+m+' min antes del examen del '+p.subjects[s].end.replace('T',' '))
 return [...issues]
}
// Find the smallest daily budget covering all cumulative deadlines. A short
// day contributes only its usable minutes. Logs occupy time but manual credit
// only reduces the remaining work, since it has no actual time interval.
export function dayBudget(p: Plan){
 const logged=new Map<any,any>(),paid=new Map<any,any>(),needs=new Map<any,any>()
 for(const l of p.log){
  logged.set(l.d,(logged.get(l.d)||0)+l.b-l.a)
  paid.set(l.id,(paid.get(l.id)||0)+l.m)
 }
 for(const t of p.tasks){
  const end=p.subjects[t.s].end
  const remaining=t.m-(t.credit||0)-(paid.get(t.id)||0)
  if(remaining>0)needs.set(end,(needs.get(end)||0)+remaining)
 }
 const windows=free(p),deadlines=[...needs.keys()].sort()
 let minimum=0,maximum=0,total=0
 for(const end of deadlines){
  total+=needs.get(end)
  const date=end.slice(0,10),time=mins(end.slice(11)),available=new Map<any,any>()
  for(const {d,a,b} of windows){
   if(d>date)break
   const m=(d===date?Math.min(time,b):b)-a
   if(m>0)available.set(d,(available.get(d)||0)+m)
  }
  const days=[...available].map(([d,m])=>[m,logged.get(d)||0])
  maximum=days.reduce((v,[m,l])=>Math.max(v,m+l),0)
  if(sum(days.map(([m])=>m))<total)return {minimum:maximum,maximum,logged}
  let lo=minimum,hi=maximum
  while(lo<hi){
   const mid=Math.floor((lo+hi)/2)
   if(sum(days.map(([m,l])=>Math.min(m,Math.max(0,mid-l))))>=total)hi=mid
   else lo=mid+1
  }
  minimum=lo
 }
 return {minimum:Math.min(maximum,Math.ceil(minimum/15)*15),maximum,logged}
}
export function cappedWindows(windows,limit,logged){
 if(!limit)return windows
 const used=new Map<any,any>(logged),out=[]
 for(const f of windows){
  const done=used.get(f.d)||0
  const b=Math.min(f.b,f.a+limit-done)
  if(b<=f.a)continue
  out.push({...f,b})
  used.set(f.d,done+b-f.a)
 }
 return out
}
// Quadratic daily load discourages peaks. Compare it in minutes to time
// spent exceeding the preferred continuous duration.
export function loadScore(result,logged,goal,target){
 const totals=new Map<any,any>(logged)
 for(const b of result.blocks)totals.set(b.d,(totals.get(b.d)||0)+b.b-b.a)
 return sum([...totals.values()].map(m=>m*m))/Math.max(1,goal)+continuousExcess(result.blocks,target)
}
