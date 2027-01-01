import {describe,expect,it} from 'vitest'
import {sinMarcar,todaySignature} from '../src/planificador/hoy'
import {plan} from '../src/planificador/optimizar'
import {provisional} from '../src/planificador/provisional'

const fecha=(i:number)=>new Date(Date.UTC(2030,3,1+i)).toISOString().slice(0,10)
const hoy=fecha(0)
function inventado(){
 return {name:'x',start:hoy,min:60,activityMin:15,goal:45,max:2,log:[],extra:[],intervals:[1,2],
  slots:Array.from({length:8},(_,i)=>[fecha(i),540,780]),
  subjects:[{name:'M1',end:fecha(9)+'T09:00',duration:120},{name:'M2',end:fecha(10)+'T09:00',duration:120}],
  tasks:[0,1].flatMap(s=>['A','B','C'].map((topic,i)=>({id:s*3+i,s,topic,type:1,m:180,gap:0})))} as any
}
// Lo que hace la app al enseñar un resultado: guardar las sesiones de hoy.
function fijado(){
 const p=inventado(),primero=plan(structuredClone(p),hoy)
 p.hoy={d:hoy,sig:todaySignature(p,hoy),blocks:primero.blocks.filter((b:any)=>b.d===hoy)}
 return p
}
const deHoy=(r:any)=>r.blocks.filter((b:any)=>b.d===hoy).map((b:any)=>({a:b.a,b:b.b,parts:b.parts}))
// Un examen antes que los demás: sin fijar el día, se colaría en lo de hoy.
function conUrgente(p:any){
 p.subjects.push({name:'Urgente',end:fecha(2)+'T09:00',duration:60})
 p.tasks.push({id:99,s:2,topic:'U',type:1,m:240,gap:0})
 return p
}

describe('respetar el día actual',()=>{
 it('no mueve las sesiones de hoy al cambiar otra cosa',()=>{
  const p=fijado(),antes=deHoy({blocks:p.hoy.blocks})
  expect(deHoy(plan(conUrgente(structuredClone({...p,fijarHoy:false})),hoy))).not.toEqual(antes)
  const r=plan(conUrgente(structuredClone(p)),hoy)
  expect(deHoy(r)).toEqual(antes)
  expect(r.blocks.some((b:any)=>b.d>hoy&&b.s===2)).toBe(true)
  expect(r.tasks.every((t:any)=>t.done===0)).toBe(true)
 },60000)
 it('recalcula hoy si cambian sus franjas',()=>{
  const p=fijado()
  p.slots[0]=[hoy,900,960]
  const r=plan(structuredClone(p),hoy)
  expect(r.blocks.filter((b:any)=>b.d===hoy).every((b:any)=>b.a>=900&&b.b<=960)).toBe(true)
  expect(deHoy(r).length).toBeGreaterThan(0)
 },60000)
 it('quita lo registrado y deja el resto donde estaba',()=>{
  const p=fijado(),[uno,...resto]=p.hoy.blocks[0].parts,a=p.hoy.blocks[0].a
  expect(resto.length).toBeGreaterThan(0)
  p.log.push({id:uno.id,d:hoy,a,b:a+uno.m,m:uno.m})
  const r=plan(structuredClone(p),hoy)
  expect(r.blocks.find((b:any)=>b.d===hoy)).toMatchObject({a:a+uno.m,parts:expect.arrayContaining(resto)})
  expect(r.critical).toEqual([])
 },60000)
 it('mientras calcula no muestra lo que ya no está en el plan',()=>{
  const p=inventado(),r=plan(structuredClone(p),hoy)
  p.tasks=p.tasks.filter((t:any)=>t.s===1)
  p.subjects.shift()
  for(const t of p.tasks)t.s=0
  const v=provisional(p,r,hoy)
  expect(v.blocks.length).toBeGreaterThan(0)
  expect(v.blocks.every((b:any)=>b.s===0&&b.parts.every((x:any)=>x.id>=3))).toBe(true)
 },60000)
})

describe('un día que pasa sin marcar',()=>{
 const manana=fecha(1)
 function pasado(){
  const p=inventado()
  p.previsto={[hoy]:[{a:540,b:660,parts:[{id:0,m:60},{id:3,m:60}]}]}
  return p
 }
 it('sigue en su día, y solo desde el día siguiente',()=>{
  expect(sinMarcar(pasado(),hoy)).toEqual([])
  expect(sinMarcar(pasado(),manana)).toMatchObject([{d:hoy,a:540,b:600,s:0},{d:hoy,a:600,b:660,s:1}])
 })
 it('quita solo lo marcado, saltado o sustituido',()=>{
  const p=pasado()
  p.log=[{id:0,d:hoy,a:540,b:570,m:30}]
  expect(sinMarcar(p,manana)).toMatchObject([{a:570,b:600,parts:[{id:0,m:30}]},{a:600,b:660}])
  p.skips=[{d:hoy,a:600,b:660}]
  expect(sinMarcar(p,manana)).toHaveLength(1)
  p.log=[{id:1,d:hoy,a:540,b:600,m:60}]
  expect(sinMarcar(p,manana)).toEqual([])
 })
})
