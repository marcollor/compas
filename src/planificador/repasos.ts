import type {Plan} from '../modelo/tipos'
export function intervals(plan: Plan){
 return Array.isArray(plan.intervals)&&plan.intervals.length>=1&&plan.intervals.length<=20&&plan.intervals.every(x=>Number.isInteger(x)&&x>=1&&x<=365)?plan.intervals:[1,2,4]
}
export function reviewLength(plan: Plan){return plan.reviewMinutes??Math.max(15,plan.activityMin??15)}
export function topicPriority(tasks){
 const ranks=new Map<any,any>()
 for(const task of tasks){
  const key=JSON.stringify([task.s,task.topic])
  if(!ranks.has(key))ranks.set(key,ranks.size)
 }
 // Called inside every sort, so build each task's key only once.
 const known=new WeakMap<any,any>()
 return t=>{
  if(!known.has(t))known.set(t,ranks.get(JSON.stringify([t.s,t.topic])))
  return known.get(t)
 }
}
export function splitReviews(plan: Plan){
 const rank=topicPriority(plan.tasks)
 const groups=new Map<any,any>()
 let id=Math.max(-1,...plan.tasks.map(t=>t.id))+1
 for(const t of plan.tasks){
  const key=JSON.stringify([t.s,t.topic])
  if(!groups.has(key))groups.set(key,[])
  if(t.type===4)groups.get(key).push(t)
  else groups.get(key).source=t
 }
 const rebuilt=[]
 for(const group of groups.values()){
  const logged=group.filter(t=>t.credit||plan.log.some(l=>l.id===t.id))
  const pending=group.filter(t=>!logged.includes(t))
  const source=group[0]||group.source
  const subject=plan.subjects?.[source.s]
  const override=subject?.reviewCount||((!subject||subject.legacyCounts)&&source.customReviews?source.reviewCount:0)
  const customReviews=!!override
  const reviewCount=override||intervals(plan).length
  const minutes=source.topicMinutes||reviewLength(plan)
  for(const task of logged)Object.assign(task,{customReviews,reviewCount})
  const number=Math.max(0,reviewCount-logged.length)
  for(let i=0;i<number;i++)rebuilt.push({s:source.s,topic:source.topic,type:4,reviewCount,customReviews,id:pending[i]?.id??id++,m:minutes,...(source.topicMinutes?{topicMinutes:minutes}:{}),gap:0,credit:0,creditDate:null})
 }
 plan.tasks=plan.tasks.filter(t=>t.type!==4||t.credit||plan.log.some(l=>l.id===t.id)).concat(rebuilt).sort((a,b)=>rank(a)-rank(b))
}
export function linkReviews(tasks,plan){
 const groups=new Map<any,any>()
 for(const t of tasks.filter(x=>x.type===4)){
  const key=JSON.stringify([t.s,t.topic.trim().toLocaleLowerCase('es')])
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(t)
 }
 for(const group of groups.values()){
  const finished=group.filter(t=>!t.left).sort((a,b)=>String(a.last).localeCompare(String(b.last)))
  const pending=group.filter(t=>t.left).sort((a,b)=>b.done-a.done)
  let previous=finished.at(-1)
  pending.forEach((t,i)=>{
   t.finalReview=i===pending.length-1
   t.gap=intervals(plan)[Math.min(intervals(plan).length-1,finished.length+i)]
   t.previousReview=previous?.id
   previous=t
  })
 }
}
// Keep each topic's minutes for progress tracking, even in a shared event.
export function groupReviewBlocks(blocks,byId){
 const result=[]
 for(const block of blocks){
  let a=block.a,current
  for(const part of block.parts){
   const type=byId.get(part.id).type
   const review=type===4
   const last=result.at(-1)
   if(review&&last?.review&&last.s===block.s&&last.d===block.d&&last.b===a){
    current=last
   }else if(!current||current.review!==review||
    (current.parts.at(-1).id!==part.id&&(type>=5||byId.get(current.parts.at(-1).id).type>=5))){
    current={d:block.d,s:block.s,a,b:a,parts:[],review}
    result.push(current)
   }
   if(current.parts.at(-1)?.id===part.id)current.parts.at(-1).m+=part.m
   else current.parts.push({...part})
   a+=part.m;current.b=a
  }
 }
 return result
}
