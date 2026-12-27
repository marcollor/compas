import type {Plan} from '../modelo/tipos'
import {clock,distance,mins} from '../modelo/utiles'

export function examTime(s){
 const end=mins(s.end.slice(11))+s.duration
 return s.end.slice(11,16)+' – '+clock(end%1440)+(end>=1440?' (+1 día)':'')
}
export function examCuts(plan: Plan,d){
 return plan.subjects.flatMap(s=>{
 const start=distance(d,s.end.slice(0,10))*1440+mins(s.end.slice(11))
 const finish=start+s.duration
 return start<1440&&finish>0?[{a:Math.max(0,start),b:Math.min(1440,finish)}]:[]
 })
}
export function free(p: Plan){
 let slots=[],lastDay,lastEnd=0
 for(let [d,a,b] of [...p.slots].sort((x,y)=>x[0].localeCompare(y[0])||x[1]-y[1])){
 if(d<p.start)continue
 if(d===lastDay)a=Math.max(a,lastEnd)
 if(a>=b)continue
 lastDay=d;lastEnd=b
 for(let l of (p.log.filter(l=>l.d===d) as {a:number,b:number}[]).concat(examCuts(p,d),(p.skips||[]).filter(x=>x.d===d)).sort((x,y)=>x.a-y.a)){
 if(l.b<=a||l.a>=b)continue
 if(l.a>a)slots.push({d,a,b:l.a})
 a=Math.max(a,l.b)
 }
 if(a<b)slots.push({d,a,b})
 }
 return slots
}
export function activityParts(list,room,preferred,minimum){
 const parts=[]
 // First allocate a preferred interval to each activity, then extend if necessary.
 for(const task of list){
  if(room<minimum)break
  let m=Math.min(room,task.left,preferred)
  if(task.left>m&&task.left-m<minimum){
   m=task.left<=room?task.left:task.left-minimum
  }
  if(m<minimum)continue
  parts.push({id:task.id,m})
  room-=m
 }
 for(const part of parts){
  if(!room)break
  const rest=list.find(t=>t.id===part.id).left-part.m
  const extra=rest<=room?rest:Math.min(room,Math.max(0,rest-minimum))
  part.m+=extra
  room-=extra
 }
 return parts
}
// Build a candidate without mutating tasks. Only the chosen subject consumes minutes.
export function activityPairs(p: Plan){
 const pairs=new Map<any,any>()
 const add=(source,dest,c)=>{
  const valid=(n,fallback)=>Number.isInteger(n)&&n>0&&n<=1440?n:fallback
  pairs.set(source,{dest,lead:valid(c?.lead,60),follow:valid(c?.follow,30),threshold:valid(c?.threshold,60)})
 }
 if(p.alternate!==false)add(1,2,p.cycle)
 for(const [index,rule] of (p.extraRules||[]).entries()){
  if(rule?.after==='column'&&rule.cycle&&rule.source<5+index&&!pairs.has(rule.source))add(rule.source,5+index,rule.cycle)
 }
 return pairs
}
export function pairedParts(ordered,minutes,minimum,preferred,adjacent,short,previousLog,pairs){
 const parts=[]
 const left=new Map<any,any>(ordered.map(t=>[t.id,t.left]))
 function take(t,m,end=false){
  if(!m)return
  parts.push({id:t.id,m,...(end?{cycleEnd:true}:{})})
  left.set(t.id,left.get(t.id)-m)
  minutes-=m
 }
 function fit(available,wanted){
  const n=Math.min(available,wanted)
  return available>n&&available-n<minimum?available-minimum:n
 }
 for(const t of ordered){
  if(!left.get(t.id))continue
  const rule=pairs.get(t.type)
  const practice=rule&&ordered.find(x=>x.type===rule.dest&&x.topic===t.topic)
  if(practice&&t.m>rule.threshold&&left.get(practice.id)>=minimum){
   const {lead,follow}=rule
   // A registered theory segment may have stopped just before practice.
   let prior=adjacent?.id===t.id?adjacent.m:0
   const partial=adjacent?.id===practice.id&&previousLog?.id===t.id
   if(prior>=lead||partial){
    const pending=partial?Math.max(0,Math.round(previousLog.m*follow/lead)-adjacent.m):Math.max(follow,minimum)
    const due=fit(left.get(practice.id),Math.min(minutes,pending))
    if(due>=minimum||partial&&due>0&&due+adjacent.m>=minimum)take(practice,due,true)
    prior=0
   }
   while(left.get(t.id)&&left.get(practice.id)>=minimum){
    const theory=left.get(t.id),exercises=left.get(practice.id)
    const floor=short&&adjacent?.id===t.id?Math.min(minimum,theory):minimum
    if(minutes<floor+minimum)return parts
    const target=Math.max(minimum,lead-prior)
    const cycles=Math.ceil(theory/Math.max(lead,minimum))
    const share=Math.max(minimum,Math.min(follow,Math.floor(exercises/cycles)))
    let study=fit(theory,Math.min(target,minutes-minimum,Math.max(floor,minutes-share,Math.round(minutes*lead/(lead+follow)))))
    if(study<floor)return parts
    let work=fit(exercises,Math.min(minutes-study,share,Math.max(minimum,Math.round((study+prior)*follow/lead))))
    if(work<minimum){
     if(exercises>minutes-study)return parts
     work=exercises
    }
    // Use a short tail for practice if another complete pair would not fit.
    if(minutes-study-work<2*minimum&&exercises-(minutes-study)>=minimum)work=minutes-study
    take(t,study)
    take(practice,work,true)
    prior=0
   }
  }
  if(!left.get(t.id))continue
  const available=left.get(t.id)
  const amount=fit(available,Math.min(minutes,t.type===4?preferred:available))
  if(amount<minimum&&!(short&&adjacent?.id===t.id&&amount===available))break
  take(t,amount)
  if(amount<available)break
 }
 return parts
}
export function separateCycles(blocks,minSession){
 return blocks.flatMap(block=>{
  if(!block.parts.some(x=>x.cycleEnd))return [block]
  let a=block.a,b=a,parts=[]
  const result=[]
  for(const part of block.parts){
   b+=part.m
   parts.push({id:part.id,m:part.m})
   if(b===block.b||(part.cycleEnd&&b-a>=minSession&&block.b-b>=minSession)){
    result.push({...block,a,b,parts})
    a=b;parts=[]
   }
  }
  return result
 })
}
