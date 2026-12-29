import {describe,expect,it} from 'vitest'
import {plan} from '../src/planificador/optimizar'
import {waitsFor} from '../src/planificador/prioridad'

const fecha=(i:number)=>new Date(Date.UTC(2030,3,1+i)).toISOString().slice(0,10)
// Dos asignaturas de tres temas; `first` marca las columnas de la primera.
function inventado(first?:number[],dias=12,minutos=240){
 const tasks:any[]=[]
 for(let s=0;s<2;s++)for(const topic of ['A','B','C'])for(const [type,m] of [[1,120],[2,90],[4,15],[4,15]])
  tasks.push({id:tasks.length,s,topic,type,m,gap:0})
 return {name:'x',start:fecha(0),min:60,activityMin:15,goal:45,max:2,log:[],extra:[],intervals:[1,2],
  slots:Array.from({length:dias},(_,i)=>[fecha(i),540,540+minutos]),
  subjects:[{name:'M1',end:fecha(dias)+'T09:00',duration:120,...(first?{first}:{})},{name:'M2',end:fecha(dias+1)+'T09:00',duration:120}],
  tasks} as any
}
const minutos=(r:any,p:any,s:number,type:number)=>r.blocks.flatMap((b:any)=>{
 let a=b.a
 return b.parts.map((x:any)=>({d:b.d,a,b:a+=x.m,t:p.tasks[x.id]}))
}).filter((x:any)=>x.t.s===s&&x.t.type===type).map((x:any)=>({d:x.d,a:x.a,b:x.b,inicio:x.d+String(x.a).padStart(4,'0'),fin:x.d+String(x.b).padStart(4,'0')}))
const primero=(l:any[])=>l.map(x=>x.inicio).sort()[0]
const ultimo=(l:any[])=>l.map(x=>x.fin).sort().at(-1)

describe('completar una columna antes de seguir',()=>{
 it('termina toda la teoría antes del primer ejercicio y no afecta a la otra asignatura',()=>{
  const p=inventado([1]),r=plan(structuredClone(p),p.start)
  expect(r.tasks.every((t:any)=>!t.left)).toBe(true)
  expect(ultimo(minutos(r,p,0,1))<=primero(minutos(r,p,0,2))).toBe(true)
  expect(primero(minutos(r,p,1,2))<ultimo(minutos(r,p,1,1))).toBe(true)
  // Los repasos no esperan a los ejercicios.
  expect(primero(minutos(r,p,0,4))<primero(minutos(r,p,0,2))).toBe(true)
 },60000)
 it('sin la marca los ejercicios se intercalan con la teoría',()=>{
  const p=inventado(),r=plan(structuredClone(p),p.start)
  expect(primero(minutos(r,p,0,2))<ultimo(minutos(r,p,0,1))).toBe(true)
 },60000)
 it('respeta el orden aunque no quepa todo, también repartiendo el recorte',()=>{
  for(const shortage of [undefined,'spread']){
   const p={...inventado([1],6,150),...(shortage?{shortage}:{})},r=plan(structuredClone(p),p.start)
   const teoria=minutos(r,p,0,1),ejercicios=minutos(r,p,0,2)
   expect(r.tasks.some((t:any)=>t.left)).toBe(true)
   if(ejercicios.length){
    expect(r.tasks.filter((t:any)=>t.s===0&&t.type===1).every((t:any)=>!t.left)).toBe(true)
    expect(ultimo(teoria)<=primero(ejercicios)).toBe(true)
   }
  }
 },60000)
 it('una columna marcada no se adelanta a lo que ella necesita',()=>{
  const p=inventado([2])
  p.extra=['Simulacro']
  const waits=waitsFor(p,0)
  expect([waits(1),waits(2),waits(4),waits(5)]).toEqual([[],[],[],[2]])
 })
})
