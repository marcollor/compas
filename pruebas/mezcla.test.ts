import {describe,expect,it} from 'vitest'
import {auditSchedule} from '../src/planificador/auditoria'
import {continuousExcess,plan} from '../src/planificador/optimizar'
import {escenarios} from './escenarios'
import {planOriginal} from './original'

const inventado=(nombre:string)=>structuredClone(escenarios.find(e=>e.nombre===nombre)!.plan)

describe('mezcla de asignaturas',()=>{
 it('acorta los tramos largos sin dejar nada fuera',()=>{
  const p=inventado('Cuatrimestre'),r=plan(structuredClone(p),p.start)
  const antes=planOriginal()(structuredClone(p),p.start)
  expect(r.mixed).toBe(true)
  expect(r.tasks.every((t:any)=>!t.left)).toBe(true)
  expect(r.critical).toEqual([])
  expect(continuousExcess(r.blocks,90)).toBeLessThan(continuousExcess(antes.blocks,90))
 },60000)
})

describe('sesiones ya registradas',()=>{
 it('no dan una alerta al cambiar las pausas',()=>{
  const p=inventado('Sprint')
  // Sesión registrada que ahora cae sobre una pausa.
  p.log=[{id:0,d:p.start,a:570,b:630,m:60}]
  p.periodMin=60
  const alertas=auditSchedule(p,[]).filter(x=>x.startsWith('Fuera de disponibilidad'))
  expect(alertas).toEqual([])
 })
})
