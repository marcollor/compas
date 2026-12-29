import {describe,expect,it} from 'vitest'
import {continuousExcess,plan} from '../src/planificador/optimizar'
import {aleatorios,escenarios} from './escenarios'
import {planOriginal} from './original'

const original=planOriginal()

/** Igual que la versión anterior, salvo cuando se ha mezclado para acortar tramos. */
function comparar(p:any,r:any){
 const antes=original(structuredClone(p),p.start)
 if(!r.mixed)return expect(r).toEqual(antes)
 const tope=Math.max(p.min,p.continuousMin||90)
 expect(antes.tasks.some((t:any)=>t.left)).toBe(false)
 expect(continuousExcess(r.blocks,tope)).toBeLessThan(continuousExcess(antes.blocks,tope))
}

/** Reglas que todo calendario debe cumplir. Devuelve los minutos sin colocar. */
function comprobar(p:any,r:any){
 const puesto=p.tasks.map(()=>0)
 let anterior:any
 for(const b of [...r.blocks].sort((x,y)=>x.d.localeCompare(y.d)||x.a-y.a)){
  expect(b.b).toBeGreaterThan(b.a)
  expect(p.slots.some(([d,a,z]:any)=>d===b.d&&a<=b.a&&b.b<=z),'fuera de horario').toBe(true)
  expect(!anterior||anterior.d!==b.d||anterior.b<=b.a,'solapamiento').toBe(true)
  anterior=b
  const inicio=Date.parse(b.d+'T00:00Z')
  expect(inicio+b.b*60000,'fuera de plazo').toBeLessThanOrEqual(Date.parse(p.subjects[b.s].end+'Z'))
  for(const e of p.subjects){
   const t=Date.parse(e.end+'Z')
   expect(inicio+b.b*60000<=t||inicio+b.a*60000>=t+e.duration*60000,'coincide con un examen').toBe(true)
  }
  expect(b.parts.reduce((n:number,x:any)=>n+x.m,0)).toBe(b.b-b.a)
  for(const x of b.parts){expect(p.tasks[x.id].s).toBe(b.s);expect(x.m).toBeGreaterThan(0);puesto[x.id]+=x.m}
 }
 for(const t of r.tasks){expect(t.left).toBeGreaterThanOrEqual(0);expect(puesto[t.id]+t.left).toBe(p.tasks[t.id].m)}
 return r.tasks.reduce((n:number,t:any)=>n+t.left,0)
}

describe('escenarios inventados',()=>{
 for(const {nombre,plan:p,cabe} of escenarios)it(nombre,()=>{
  const copia=structuredClone(p),r=plan(copia,p.start)
  expect(copia).toEqual(p)
  expect(comprobar(p,r)===0).toBe(cabe)
  comparar(p,r)
 },60000)
})

describe('planes aleatorios: mismas reglas y mismo resultado que la versión anterior',()=>{
 it.each(aleatorios(150).map((p,i)=>[i,p] as const))('plan %i',(_,p)=>{
  const r=plan(structuredClone(p),p.start)
  comprobar(p,r)
  comparar(p,r)
 },60000)
})
