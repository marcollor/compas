import type {Plan} from '../modelo/tipos'
import {sum} from '../modelo/utiles'
import {buildSchedule} from './construir'
import {continuousExcess} from './optimizar'

// Busca un reparto que mezcle asignaturas cada día sin pasar el máximo seguido.
// Parte de un ritmo diario por asignatura y corrige el de la que se queda atrás.
// Es determinista y para cuando deja de mejorar.
export function mixedSchedule(p: Plan,rounds=1200,patience=400){
 const target=Math.max(p.min,p.continuousMin||90),n=p.subjects.length
 const dates=new Set<any>(p.slots.map(s=>s[0]))
 let seed=1234
 const random=(k:number)=>{seed=seed*16807%2147483647;return seed%k}
 const compare=(a:number[],b:number[])=>{const i=a.findIndex((v,i)=>v!==b[i]);return i<0?0:a[i]-b[i]}
 let best,stale=0
 function consider(mix){
  const result=buildSchedule(p,true,mix.caps,new Set<any>(),{dates,turn:target,mix})
  const days=new Map<string,number[]>()
  for(const b of result.blocks){
   if(!days.has(b.d))days.set(b.d,p.subjects.map(()=>0))
   days.get(b.d)[b.s]+=b.b-b.a
  }
  // Lo que no cabe, el exceso sobre el máximo seguido y los días de poca mezcla.
  const score=[sum(result.tasks.map(t=>t.left)),continuousExcess(result.blocks,target),sum([...days.values()].map(v=>Math.max(...v)**2))]
  const change=best?compare(score,best.score):-1
  if(change<0&&(!best||score[0]<best.score[0]||score[1]<best.score[1]))stale=0
  if(change<=0)best={mix,result,score}
 }
 const each=value=>p.subjects.map(()=>value)
 for(const margin of [5,3,7,2])for(const size of [target,90,75,120])
  consider({margin:each(margin),size,uneven:size>100,boost:each(1),caps:each(target)})
 for(let k=0;k<rounds&&stale<patience;k++,stale++){
  if(!best.score[0]&&best.score[1]<=60)break
  const mix={...best.mix,margin:best.mix.margin.slice(),boost:best.mix.boost.slice(),caps:best.mix.caps.slice()}
  const left=p.subjects.map((_,i)=>sum(best.result.tasks.filter(t=>t.s===i).map(t=>t.left)))
  const late=left.indexOf(Math.max(...left))
  const i=left[late]&&random(2)?late:random(n),move=random(10)
  if(move<3)mix.margin[i]=random(16)
  else if(move===3)mix.size=[75,90,target][random(3)]
  else if(move===4)mix.uneven=!mix.uneven
  else if(move<7)mix.caps[i]=target+30*random(4)
  else mix.boost[i]*=left[i]?[1.3,1.8,2.5][random(3)]:[1.15,1.4,2,.87,.7,.5][random(6)]
  consider(mix)
 }
 if(best.score[0])return null
 return {...best.result,excess:best.score[1]}
}
