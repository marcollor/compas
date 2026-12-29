import type {Plan} from '../modelo/tipos'
import {day,h,mins,sum} from '../modelo/utiles'
import {cappedWindows} from './auditoria'
import {activityPairs,activityParts,free,pairedParts,separateCycles} from './franjas'
import {studyWeights,subjectPressure} from './optimizar'
import {waitsFor} from './prioridad'
import {groupReviewBlocks,linkReviews,topicPriority} from './repasos'

export function buildSchedule(p: Plan,early,caps,skipFinals=new Set<any>(),rotation=null){
 let constrained=false
 const target=Math.max(p.min,p.continuousMin||90)
 const pairs=activityPairs(p)
 const waits=p.subjects.map((_,i)=>waitsFor(p,i))
 // Nothing alternates with a column that has to be completed first.
 const subjectPairs=waits.map(w=>new Map([...pairs].filter(([source,rule])=>!w(rule.dest).includes(source))))
 const counts=t=>t.type!==4&&(t.type<5||p.extraRules?.[t.type-5]?.count!==false)
 // Keep session limits even when a log, exam or reservation splits the window.
 const sessions=p.slots.map(([d,a,b])=>({d,a,b,used:new Set<any>(),limited:true}))
 for(const session of sessions){
  for(const log of p.log)if(log.d===session.d&&log.a<session.b&&log.b>session.a){
   const task=p.tasks.find(t=>t.id===log.id)
   if(task&&counts(task))session.used.add(task.s)
  }
 }
 const minimum=p.activityMin??15
 const preferred=p.goal??45
 let slots=cappedWindows(free(p),p.dailyCap,p.logged),blocks=[],warnings=[]
 let tasks:any[]=p.tasks.filter(t=>!p.activeSubjects||p.activeSubjects.has(t.s)).map(t=>{
 let logs=p.log.filter(l=>l.id===t.id)
 const done=sum(logs.map(l=>l.m))+(t.credit||0)
 return {...t,done,left:t.m-done,end:p.subjects[t.s].end,last:[...logs.map(l=>l.d),t.creditDate].filter(Boolean).sort().at(-1)}
 })
 const subjectTasks=p.subjects.map((_,i)=>tasks.filter(t=>t.s===i))
 const rank=topicPriority(tasks)
 linkReviews(tasks,p)
 const byId=new Map<any,any>(tasks.map(t=>[t.id,t]))
 const groups=new Map<any,any>()
 for(const t of tasks){
  if(!groups.has(rank(t)))groups.set(rank(t),[])
  groups.get(rank(t)).push(t)
 }
 function topicDependencies(t){
  const group=groups.get(rank(t))
  const study=group.filter(x=>x.type===1)
  if(t.type===1)return []
  if(t.type>=5){
   const after=p.extraRules?.[t.type-5]?.after
   if(after==='column')return group.filter(x=>x.type===p.extraRules[t.type-5].source)
   if(after==='free')return []
   if(after==='theory')return study
   return group.filter(x=>x.type===1||x.type===2)
  }
  // If exercises wait for a whole column, reviews must not wait for exercises.
  if(t.type===4&&!waits[t.s](2).length&&study.some(x=>x.m>(p.cycle?.threshold??60)))return group.filter(x=>x.type===1||x.type===2)
  return t.type===4&&!study.length?group.filter(x=>x.type!==4):study
 }
 function dependenciesOf(t){
  const first=waits[t.s](t.type)
  const own=topicDependencies(t)
  return first.length?[...new Set<any>([...own,...subjectTasks[t.s].filter(x=>first.includes(x.type))])]:own
 }
 const requirements=new Map<any,any>(tasks.map(t=>[t,dependenciesOf(t)]))
 const prerequisites=t=>requirements.get(t)
 for(const f of slots)f.session=sessions.find(x=>x.d===f.d&&x.a<=f.a&&x.b>=f.b)
 // Cut long windows into turns, so that one subject cannot take them whole.
 if(rotation?.mix)slots=slots.flatMap(f=>{
  const length=f.b-f.a,size=rotation.mix.size,whole=[{...f}]
  if(length<=size)return whole
  // Full turns with a shorter one for another subject in between, or equal turns.
  let sizes
  if(rotation.mix.uneven&&length>=size+p.min){
   sizes=length>=2*size+p.min?[size,length-2*size,size]:[size,length-size]
  }else{
   const n=Math.max(1,Math.min(Math.floor(length/p.min),Math.ceil(length/size)))
   const each=Math.floor(length/n/5)*5
   sizes=Array.from({length:n},(_,i)=>i===n-1?length-each*i:each)
  }
  let a=f.a
  return sizes.map(m=>({...f,a,b:a+=m}))
 })
 const held=new Set<any>()
 let limits=[...new Set<any>(tasks.map(t=>t.end))].sort()
 const examWeek=day(limits[0]?.slice(0,10)||p.start,-7)
 const capacity=(f,e)=>f.d<e.slice(0,10)?f.b-f.a:f.d===e.slice(0,10)?Math.max(0,Math.min(f.b,mins(e.slice(11)))-f.a):0
 const need=e=>sum(tasks.filter(t=>t.end<=e&&!held.has(t.id)).map(t=>t.left))
 for(let e of limits){
 let available=sum(slots.map(f=>capacity(f,e)))
 if(need(e)>available)warnings.push('Déficit acumulado antes de '+e.replace('T',' ')+': '+h(need(e)-available)+' · Necesitas '+h(need(e))+' y dispones de '+h(available))
 }

 const reserved=[]
 for(const task of tasks.filter(t=>t.finalReview&&!skipFinals.has(t.id)).sort((a,b)=>a.end.localeCompare(b.end)||a.s-b.s||rank(b)-rank(a))){
  const prior=tasks.filter(t=>t.s===task.s&&t.topic===task.topic&&t.type===4&&t.left&&!t.finalReview)
  const source=prerequisites(task)
  let earliest=[p.start,...source.map(t=>t.last).filter(Boolean)].sort().at(-1)
  if(source.some(t=>t.left)){
   const first=slots.find(f=>f.d>=earliest&&capacity(f,task.end)>=minimum)
   if(!first)continue
   earliest=first.d
  }
  for(const t of prior)earliest=day(earliest,t.gap)
  for(const f of [...slots].reverse()){
   const room=capacity(f,task.end)
   if(f.d<day(earliest,1)||room<task.left)continue
   const b=f.a+room,a=b-task.left
   reserved.push({d:f.d,a,b,s:task.s,parts:[{id:task.id,m:task.left}],task})
   held.add(task.id)
   if(b<f.b){
    const tail={d:f.d,a:b,b:f.b,session:f.session}
    slots.splice(slots.indexOf(f)+1,0,tail)

   }
   f.b=a
   break
  }
 }
 function ready(t,d,a=0){
 if(t.type<=1&&!prerequisites(t).length)return true
 const group=prerequisites(t)
 if(group.some(x=>x.left))return false
 let base=group.map(x=>x.last).filter(Boolean).sort().at(-1)||p.start
 if(t.type!==4)return base<=d&&!p.log.some(l=>l.d===d&&l.b>a&&group.some(x=>x.id===l.id))
 const previous=byId.get(t.previousReview)
 if(previous?.left)return false
 const anchor=previous?.last&&previous.last>base?previous.last:base
 t.earliest=t.done&&t.last?day(t.last,1):day(anchor,t.finalReview?1:t.gap)
 return t.earliest<=d
 }
 for(let d of [...new Set<any>(slots.map(f=>f.d))]){
 let quota=early?Infinity:0,used=0
 const rotate=rotation?.dates.has(d)
 const turn=rotate?rotation.turn:target
 const dayMinutes=p.subjects.map((_,i)=>sum(p.log.filter(l=>l.d===d&&byId.get(l.id)?.s===i).map(l=>l.b-l.a)))
 let future=slots.filter(f=>f.d>d)
 const futureMinutes=p.subjects.map(s=>sum(future.map(f=>capacity(f,s.end))))
 // Cumulative deficits set today's quota, not individual priority.
 const urgent=e=>need(e)-sum(future.map(f=>capacity(f,e)))
 for(let e of limits){
 let days=new Set<any>(slots.filter(f=>f.d>=d&&capacity(f,e)>0).map(f=>f.d)).size
 if(days)quota=Math.max(quota,Math.ceil(need(e)/days),urgent(e))
 }
 const daily=rotation?.daily?.get(d)
 const policy=rotation?.balance
 const weights=policy
  ?studyWeights(p,tasks,held,d,futureMinutes,blocks,byId,target,policy):null
 const dailyLoad=i=>dayMinutes[i]+weights[i]
 // Daily share each subject needs to finish early enough for its reviews.
 const pace=rotation?.mix?p.subjects.map((s,i)=>{
  const open=subjectTasks[i].filter(t=>t.left&&!t.finalReview)
  const margin=rotation.mix.margin?.[i]??rotation.mix.margin
  const last=day(s.end.slice(0,10),-margin)
  const days=new Set<any>(slots.filter(f=>f.d>=d&&f.d<=last).map(f=>f.d)).size
  return (rotation.mix.boost?.[i]??1)*sum(open.filter(t=>t.type!==4).map(t=>t.left))/Math.max(1,days)
 }):null
 const share=i=>(dayMinutes[i]+45)/Math.max(.1,pace[i])
 const studied=new Set<any>()
 let previousSession,earlier
 for(let f of slots.filter(x=>x.d===d)){
 if(daily&&previousSession!==f.session){
  for(const l of p.log)if(l.d===d&&l.b<=f.session.a&&byId.has(l.id)&&byId.get(l.id).type!==4)studied.add(byId.get(l.id).s)
  earlier=new Set<any>(studied)
  previousSession=f.session
 }
 const subjectsUsed=f.session.used
 while(f.a<f.b){
 const diversify=daily&&earlier.size&&(daily==='all'||studied.size===earlier.size)
 const pressure=subjectPressure(tasks,held,futureMinutes)
 let options=p.subjects.map((s,i)=>{
 if(p.activeSubjects&&!p.activeSubjects.has(i))return
 const cap=caps[i]
 if(s.end.slice(0,10)<d||!subjectTasks[i].some(t=>t.left&&!t.finalReview))return
 const atLimit=f.session.limited&&subjectsUsed.size>=p.max&&!subjectsUsed.has(i)
 // Time already spent immediately before this gap counts towards the minimum.
 let boundary=f.a,adjacent
 // Look across adjoining windows and completed work, stopping at a break.
 let idx=blocks.length-1
 while(boundary>0){
  const before=blocks[idx]
  if(before?.d===d&&before.b===boundary&&before.s===i){
   boundary=before.a;idx--;continue
  }
  const log=p.log.find(l=>l.d===d&&l.b===boundary&&l.a<boundary&&byId.get(l.id)?.s===i)
  if(!log)break
  if(boundary===f.a)adjacent=log
  boundary=log.a
 }
 const elapsed=f.a-boundary
 const resume=adjacent&&byId.get(adjacent.id)
 const short=resume&&(!atLimit||!counts(resume))&&resume.type!==4&&resume.left>0&&resume.left<minimum&&
  resume.left+adjacent.b-adjacent.a>=minimum&&ready(resume,d,f.a)&&capacity(f,s.end)>=resume.left
 let list=subjectTasks[i].filter(t=>(!atLimit||!counts(t))&&!t.finalReview&&t.left>0&&(t.type===4||t.left>=minimum)&&ready(t,d,f.a)).sort((a,b)=>Number(b.type===4)-Number(a.type===4)||rank(a)-rank(b))
 // Count dependent work only if its study can finish inside this block.
 const available=capacity(f,s.end)
 // Even during a relaxed pass, try a normal block before extending a run.
  const nearExams=early==='examWeek'&&d>examWeek&&available<=target*2
 const relaxed=early==='deadline'||nearExams||early!=='examWeek'&&available<target+p.min
 const ceiling=elapsed||(relaxed&&!rotate)?cap:turn
 const room=Math.min(available,Math.max(0,Math.min(cap,ceiling)-elapsed))
 // Keep even five-minute reviews intact and separate from practice pairs.
 const reviews=list.filter(t=>t.type===4)
 if(reviews.length){
  const parts=[]
  let remaining=room
  for(const t of reviews){
   if(t.left>remaining){
    if(t.left<=available&&t.left>cap-elapsed)constrained=true
    continue
   }
   parts.push({id:t.id,m:t.left})
   remaining-=t.left
  }
  if(parts.length)return {i,parts,review:true,risk:pressure[i]>0,end:s.end,elapsed,load:0}
  list=list.filter(t=>t.type!==4)
 }
 if(short)list.unshift(resume)
 const next=atLimit?[]:subjectTasks[i].filter(t=>t.type===2&&t.left>=minimum&&!list.includes(t)&&
  prerequisites(t).some(x=>x.left)&&prerequisites(t).every(x=>!x.left||list.includes(x))&&
  prerequisites(t).every(x=>!x.last||x.last<=d)&&!p.log.some(l=>l.d===d&&l.b>f.a&&prerequisites(t).some(x=>x.id===l.id)))
 // Additional activities are never exercise partners. They can follow their
 // prerequisites in the same window, including when those finish mid-block.
 const following=[]
 // Sources can only point to earlier columns. Resolve chains in column order.
 for(const t of tasks.filter(x=>x.s===i&&x.type>=5&&(!atLimit||!counts(x))&&x.left>=minimum&&!list.includes(x)).sort((a,b)=>a.type-b.type)){
  const required=prerequisites(t)
  if(required.some(x=>x.left)&&required.every(x=>!x.left||list.includes(x)||next.includes(x)||following.includes(x))&&
     required.every(x=>!x.last||x.last<=d)&&!p.log.some(l=>l.d===d&&l.b>f.a&&required.some(x=>x.id===l.id)))following.push(t)
 }
 const total=sum([...list,...next,...following].map(t=>t.left))
 const risk=pressure[i]>0
 let review=list.some(t=>t.type===4)
 const previous=blocks.at(-1)
 const continuing=previous&&previous.d===d&&previous.b===f.a&&previous.s===i
 // Let the last exercises finish even when the remaining budget is shorter
 // than a regular session. The activity minimum still applies.
 const lastPractice=total<p.min&&list.some(t=>t.type===2&&prerequisites(t).some(x=>x.m>60&&!x.left))
 const min=continuing||review||lastPractice?minimum:Math.max(short?resume.left:minimum,p.min-elapsed)
 if(used>=quota&&!risk&&!review&&!pace)return
 if(Math.min(available,total)>cap-elapsed&&Math.min(available,total)>=min)constrained=true
 if(Math.min(room,total)<min)return
 let limit=Math.min(room,total)
 let length=Math.min(limit,Math.max(min,quota-used,...list.filter(t=>t.type===4).map(t=>t.left)))
 if(total>length&&total-length<p.min&&limit===total)length=total
 if(!early&&total>length&&total-length<p.min&&limit<total&&total-p.min>=min)length=total-p.min
 const stage=t=>waits[i](t.type).length
 const ordered=[...list,...next,...following].sort((a,b)=>Number(b.type===4)-Number(a.type===4)||stage(a)-stage(b)||rank(a)-rank(b)||a.type-b.type)
 const paired=ordered.filter(t=>{
  const rule=subjectPairs[i].get(t.type)
  return rule&&t.m>rule.threshold&&ordered.some(x=>x.type===rule.dest&&x.topic===t.topic)
 })
 for(const t of paired){
  const rule=subjectPairs[i].get(t.type)
  length=Math.min(limit,Math.max(length,rule.lead+rule.follow))
 }
 function allocate(minutes){
  if(next.length||ordered.some(t=>t.type>=5)){
   const previousLog=adjacent&&p.log.find(l=>l.d===d&&l.b===adjacent.a)
   return pairedParts(ordered,minutes,minimum,preferred,adjacent,short,previousLog,subjectPairs[i])
  }
  const parts=short
   ?[{id:resume.id,m:resume.left},...activityParts(list.slice(1),minutes-resume.left,preferred,minimum)]
   :activityParts(list,minutes,preferred,minimum)
  const remaining=minutes-sum(parts.map(x=>x.m))
  if(remaining>=minimum){
   const unlocked=next.filter(t=>prerequisites(t).every(x=>!x.left||parts.some(part=>part.id===x.id&&part.m===x.left)))
   parts.push(...activityParts(unlocked,remaining,preferred,minimum))
  }
  return parts
 }
 let parts=allocate(length)
 if(sum(parts.map(x=>x.m))<min)parts=allocate(limit)
 if(sum(parts.map(x=>x.m))<min)return
 return {i,parts,risk,review,end:s.end,elapsed,load:Math.floor(dayMinutes[i]/target)}
 }).filter(Boolean).sort((a:any,b:any)=>b.risk-a.risk||b.review-a.review||
  Number(a.elapsed>=turn)-Number(b.elapsed>=turn)||
  (pace&&!a.review&&!a.risk?share(a.i)-share(b.i)||pace[b.i]-pace[a.i]:0)||
  (weights&&!a.review&&!a.risk?dailyLoad(a.i)-dailyLoad(b.i):0)||
  (diversify&&!a.review&&!a.risk?Number(earlier.has(a.i))-Number(earlier.has(b.i)):0)||
  (early==='deadline'||a.risk||a.review?a.end.localeCompare(b.end):0)||a.load-b.load||a.end.localeCompare(b.end))
 if(!options.length)break
 const o=options[0],a=f.a,parts=o.parts
 if(!o.review)studied.add(o.i)
 dayMinutes[o.i]+=sum(parts.map(x=>x.m))
 for(let part of parts){
  const t=byId.get(part.id)
  t.left-=part.m;if(!t.last||d>t.last)t.last=d;if(t.type===4)t.earliest=day(d,1);f.a+=part.m;used+=part.m
 }
 if(parts.some(part=>counts(byId.get(part.id))))subjectsUsed.add(o.i)
 let prev=blocks.at(-1)
 if(prev&&prev.d===d&&prev.b===a&&prev.s===o.i){prev.parts.push(...parts);prev.b=f.a}
 else blocks.push({d,a,b:f.a,s:o.i,parts})
 if(f.b===f.a)break
 }
 }
 }

 const failed=[]
 for(const {task,...b} of reserved){
  if(!ready(task,b.d)){failed.push(task.id);continue}
  task.left=0;task.last=b.d
  blocks.push(b)
 }
 // Retry once without impossible reservations so they cannot displace study.
 if(failed.length&&!skipFinals.size)return buildSchedule(p,early,caps,new Set<any>(failed),rotation)
 blocks.sort((a,b)=>a.d.localeCompare(b.d)||a.a-b.a)
 for(const t of tasks.filter(t=>t.type===4&&t.left)){
  if(t.finalReview)warnings.push(p.subjects[t.s].name+' · '+t.topic+': no cabe el repaso final antes del examen.')

  ready(t,t.end.slice(0,10))
  if(t.earliest&&t.earliest>t.end.slice(0,10))warnings.push(p.subjects[t.s].name+' · '+t.topic+': el repaso queda fuera de plazo. Primera fecha posible: '+t.earliest+'.')
 }
 return {blocks:groupReviewBlocks(separateCycles(blocks,p.min),byId),tasks,warnings,constrained,rotation:rotation&&{dates:new Set<any>(rotation.dates),turn:rotation.turn,balance:rotation.balance,mix:rotation.mix}}
}
