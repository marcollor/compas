import type {Plan} from './tipos'
import {day,esc,sum} from './utiles'
import {intervals,splitReviews} from '../planificador/repasos'

export const standardTypes=['','Estudio','Ejercicios','','Repaso']
// Keep persisted numeric IDs stable. Type 3 belonged to the old Test column.
export function budgetTypes(plan: Plan){
 return [1,2,...(plan.extra||[]).map((_,i)=>5+i),4]
}
export function migrate(old){
 let p={name:old.name,start:old.start,subjects:old.subjects.map((name,i)=>({name,end:day(old.start,[17,21,22,24,29][i]??old.days.length)+'T09:00'})),slots:[],tasks:[],log:[],min:60,goal:45,max:2,activityMin:15,extra:[]}
 old.days.forEach((list,i)=>{
 let total=Math.round(sum(list.map(v=>v[1]))*60)
 let first=Math.min(total,180)
 if(first)p.slots.push([day(p.start,i),540,540+first])
 if(total>first)p.slots.push([day(p.start,i),960,960+total-first])
 })
 old.q.forEach((list,s)=>list.forEach(([topic,n,c,partial])=>{
 let id=p.tasks.length
 p.tasks.push({id,s,topic,type:1,m:Math.round(n*60),gap:0})
 let left=Math.round((c?n:partial||0)*60)
 for(let slot of p.slots){
 if(!left)break
 let a=Math.max(slot[1],...p.log.filter(l=>l.d===slot[0]).map(l=>l.b))
 let m=Math.min(left,slot[2]-a)
 if(m>0){p.log.push({id,d:slot[0],a,b:a+m,m});left-=m}
 }
 if(left)p.log.push({id,d:p.start,a:0,b:0,m:left})
 }))
 return p
}
export function activityNames(plan: Plan){
 return [...standardTypes,...(plan.extra||[]).map(x=>esc(x))]
}
export function blankPlan(){
 return migrate({name:'Mi plan',start:new Date().toLocaleDateString('sv-SE'),subjects:[],days:[],q:[]})
}
export function normalizePlan(data){
 // Optional tracking fields may be missing or damaged in imported files.
 const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)
 if(data.shortage!=='spread')delete data.shortage
 if(data.skips)data.skips=(Array.isArray(data.skips)?data.skips:[]).filter(x=>x&&validDate(x.d)&&Number.isInteger(x.a)&&Number.isInteger(x.b)&&x.a>=0&&x.a<x.b&&x.b<=1440).map(({d,a,b,s,day})=>({d,a,b,...(data.subjects[s]?{s}:{}),...(day?{day:true}:{})}))
 if(data.planned)data.planned=Object.fromEntries(Object.entries(data.planned).filter(([d,m]:[string,any])=>validDate(d)&&Number.isFinite(m)&&m>=0))
 if(data.previsto)data.previsto=Object.fromEntries(Object.entries(data.previsto).filter(([d,list]:[string,any])=>validDate(d)&&Array.isArray(list)).map(([d,list]:[string,any])=>[d,list.filter(x=>x&&Number.isInteger(x.a)&&Number.isInteger(x.b)&&Array.isArray(x.parts))]))
 for(const l of data.log||[])if(l.real!=null&&!(Number.isInteger(l.real)&&l.real>0))delete l.real
 if(data.tasks.some(t=>t.type===3)){
  data.extra??=[]
  let name='Test (anterior)',n=2
  while(data.extra.includes(name))name='Test (anterior '+(n++)+')'
  const type=4+data.extra.push(name)
  for(const t of data.tasks)if(t.type===3)t.type=type
 }
 // Migrate old per-topic counts when the whole subject agrees.
 for(const [i,subject] of data.subjects.entries()){
  if(subject.reviewCount!=null)continue
  const reviews=data.tasks.filter(t=>t.type===4&&t.s===i)
  const counts=new Set<any>(reviews.map(t=>t.customReviews?t.reviewCount:0))
  if(counts.size===1&&reviews[0].customReviews)subject.reviewCount=reviews[0].reviewCount
  if(counts.size>1)subject.legacyCounts=true
 }
 if(!data.reviewDefaults){
  for(const t of data.tasks.filter(t=>t.type===4))t.customReviews=!!t.reviewCount&&t.reviewCount!==intervals(data).length
  splitReviews(data)
  data.reviewDefaults=true
 }
 for(const t of data.tasks)if(t.type===0)t.type=1
 for(const s of data.subjects){
  if(!Number.isInteger(s.duration)||s.duration<1)s.duration=60
  if(s.first!=null&&!(Array.isArray(s.first)&&s.first.length))delete s.first
 }
}
