import type {Plan} from '../modelo/tipos'
import {day,mins} from '../modelo/utiles'
import {waitsFor} from './prioridad'

// Exchange equal-length study windows. Subject queues stay in their original
// order, so exercises never jump ahead of their theory. Reviews stay fixed.
export function interleave(p: Plan,result,target){
 if(p.subjects.length<2||!result.blocks.length)return result
 const byId=new Map<any,any>(result.tasks.map(t=>[t.id,t]))
 const locked=new Set<any>(p.log.map(l=>byId.get(l.id)?.s))
 const minutes=p.activityMin??15
 const paired=new Set<any>(result.tasks.filter(t=>t.type===1&&t.m>(p.cycle?.threshold??60)&&!waitsFor(p,t.s)(2).includes(1)).map(t=>JSON.stringify([t.s,t.topic])))
 const queues=p.subjects.map(()=>[])
 const windows=[]
 const key=t=>JSON.stringify([t.s,t.topic])
 const latest=new Map<any,any>()
 for(const b of result.blocks)if(b.review)for(const part of b.parts){
  const t=byId.get(part.id)
  if(!latest.has(key(t)))latest.set(key(t),day(b.d,-(t.finalReview?1:t.gap)))
 }
 for(const b of result.blocks){
  const fixed=b.review||locked.has(b.s)||b.b-b.a<p.min||b.parts.some(x=>byId.get(x.id).type>=5)
  let a=b.a,parts=[]
  function emit(end){
   const slot=p.slots.findIndex(([d,l,r])=>d===b.d&&a>=l&&end<=r)
   const keep=fixed||slot<0
   const item={...b,a,b:end,parts}
   const tasks=parts.map(x=>byId.get(x.id))
   const due=tasks.map(t=>latest.get(key(t))).filter(Boolean).sort()[0]
   const from=tasks.map(t=>t.creditDate).filter(Boolean).sort().at(-1)
   windows.push({d:b.d,a,b:end,s:b.s,slot,keep,item})
   if(!b.review)queues[b.s].push({item,due,from,keep})
   a=end;parts=[]
  }
  let cursor=a
  for(const part of b.parts){
   let rest=part.m
   while(rest){
    const space=target-(cursor-a)
    const task=byId.get(part.id)
    const protect=p.alternate!==false&&paired.has(key(task))&&(task.type===1||task.type===2&&rest>space)
    const cut=!fixed&&space>=minutes&&b.b-a>=target+p.min&&rest>=space&&
     (rest===space||rest-space>=minutes)&&!protect
    const n=cut?space:rest
    parts.push({id:part.id,m:n})
    cursor+=n;rest-=n
    if(cut)emit(cursor)
   }
  }
  if(parts.length)emit(b.b)
 }
 if(windows.length>180)return result
 const original=windows.map(w=>w.s)
 const longest=new Map<any,any>()
 let chain=0
 windows.forEach((w,i)=>{
  const prev=windows[i-1]
  chain=(prev&&prev.s===w.s&&prev.d===w.d&&prev.b===w.a?chain:0)+w.b-w.a
  longest.set(w.s,Math.max(chain,longest.get(w.s)||0))
 })
 const sequence=original.slice()
 const limits=p.slots.map(([d,a,b])=>{
  const used=new Set<any>()
  for(const l of p.log)if(l.d===d&&l.a<b&&l.b>a){
   const t=byId.get(l.id)
   if(t&&t.type!==4&&(t.type<5||p.extraRules?.[t.type-5]?.count!==false))used.add(t.s)
  }
  return used
 })
 function assess(output?){
  const seen=queues.map(()=>0),used=[],totals=queues.map(()=>0)
  let penalty=0,run=0,prior,current,previousOrder,sameOrder
  for(let i=0;i<windows.length;i++){
   const w=windows[i],prev=windows[i-1],s=sequence[i],m=w.b-w.a
   if(!prev||prev.d!==w.d)totals.fill(0)
   if(!prev||prev.d!==w.d){prior=new Set<any>();current=new Set<any>();previousOrder=[];sameOrder=false}
   else if(prev.slot!==w.slot){
    previousOrder=[...current]
    sameOrder=true
    for(const id of current)prior.add(id)
    current.clear()
   }
   if(!prev||prev.d!==w.d||prev.b!==w.a||sequence[i-1]!==s)run=0
   penalty+=5*(Math.max(0,run+m-target)**2-Math.max(0,run-target)**2)
   run+=m
   if(run>Math.max(target,longest.get(s)))return Infinity
   if(w.item.review){if(output)output.push(w.item);continue}
   const {item,due,from,keep}=queues[s][seen[s]++]
   if(item.b-item.a!==m||(keep||w.keep)&&item!==w.item)return Infinity
   if(item!==w.item){
    const exam=p.subjects[s].end
    if(w.d>exam.slice(0,10)||w.d===exam.slice(0,10)&&w.b>mins(exam.slice(11)))return Infinity
    if(due&&w.d>due||from&&w.d<from)return Infinity
   }
   if(limits[w.slot]&&item.parts.some(x=>byId.get(x.id).type<5||p.extraRules?.[byId.get(x.id).type-5]?.count!==false)){
    const set=used[w.slot]??=new Set<any>(limits[w.slot])
    set.add(s)
    if(set.size>p.max)return Infinity
   }
   if(!current.has(s)){
    if(prior.has(s))penalty+=target*target*2
    sameOrder=sameOrder&&previousOrder[current.size]===s
    current.add(s)
    if(sameOrder&&current.size>1&&current.size===previousOrder.length)penalty+=target*target*4
   }
   penalty+=2*totals[s]*m
   totals[s]+=m
   if(output)output.push({...item,d:w.d,a:w.a,b:w.b})
  }
  return penalty
 }
 let score=assess()
 if(!Number.isFinite(score))return result
 for(let pass=0;pass<3;pass++){
  let changed=false
  for(let i=0;i<windows.length;i++){
   const a=windows[i]
   if(a.keep)continue
   for(let j=i+1;j<Math.min(i+24,windows.length);j++){
    const b=windows[j]
    if(b.keep||sequence[i]===sequence[j]||a.b-a.a!==b.b-b.a)continue
    const first=sequence[i],second=sequence[j]
    sequence[i]=second;sequence[j]=first
    const next=assess()
    if(next<score){score=next;changed=true;break}
    sequence[i]=first;sequence[j]=second
   }
  }
  if(!changed)break
 }
 if(sequence.every((s,i)=>s===original[i]))return result
 const blocks=[]
 assess(blocks)
 result.blocks=blocks
 for(const t of result.tasks){
  const dates=blocks.filter(b=>b.parts.some(x=>x.id===t.id)).map(b=>b.d)
  if(dates.length)t.last=[...dates,t.creditDate,...p.log.filter(l=>l.id===t.id).map(l=>l.d)].filter(Boolean).sort().at(-1)
 }
 return result
}
