import {describe, expect, it} from 'vitest'
import {aEventos, comparar, escribirMarca, esDeCompas, leerMarca} from '../src/sincronizacion/eventos'

const actividad = {id: 'study-2030-04-02-540-0', d: '2030-04-02', a: 540, b: 600, name: 'Sesión', description: 'detalle'}
const eventos = (x = {}) => aEventos([{...actividad, ...x}], 'Europe/Madrid')

describe('sincronización con Google Calendar', () => {
  it('usa identificadores estables y válidos para Google', async () => {
    const [a] = await eventos(), [b] = await eventos({name: 'Otra'})
    expect(a.id).toBe(b.id)
    expect(a.id).toMatch(/^[0-9a-v]{5,}$/)
    expect(a.start).toEqual({dateTime: '2030-04-02T09:00:00', timeZone: 'Europe/Madrid'})
  })
  it('avisa al empezar, salvo en lo ya hecho', async () => {
    expect((await eventos())[0].reminders).toEqual({useDefault: false, overrides: [{method: 'popup', minutes: 0}]})
    expect((await eventos({tipo: 'hecho'}))[0].reminders.overrides).toEqual([])
  })
  it('pasa de medianoche al día siguiente', async () => {
    const [a] = await eventos({a: 1410, b: 1470})
    expect(a.end.dateTime).toBe('2030-04-03T00:30:00')
  })
  it('no repite lo que ya está y cambia lo distinto', async () => {
    const actuales = await eventos()
    expect(comparar(await eventos(), actuales, '2030-04-01T00:00')).toEqual({crear: [], cambiar: [], borrar: [], hechasBorradas: 0})
    expect(comparar(await eventos({name: 'Otra'}), actuales, '2030-04-01T00:00').cambiar).toHaveLength(1)
  })
  it('recupera un evento borrado en vez de crearlo', async () => {
    const [a] = await eventos()
    const r = comparar([a], [{id: a.id, status: 'cancelled'}], '2030-04-01T00:00')
    expect([r.crear.length, r.cambiar.length]).toEqual([0, 1])
  })
  it('borra las sesiones que sobran, pero no los exámenes pasados', async () => {
    const sesion = await eventos(), examen = await eventos({tipo: 'examen'})
    expect(comparar([], sesion, '2030-05-01T00:00').borrar).toHaveLength(1)
    expect(comparar([], examen, '2030-05-01T00:00').borrar).toHaveLength(0)
    expect(comparar([], examen, '2030-04-01T00:00').borrar).toHaveLength(1)
  })
  it('el estudio hecho sigue al registro de su plan y se conserva el de otros', async () => {
    const hecho = await aEventos([{...actividad, tipo: 'hecho'}], 'Europe/Madrid', 'a')
    expect(comparar([], hecho, '2030-05-01T00:00', 'a')).toMatchObject({borrar: [hecho[0].id], hechasBorradas: 1})
    expect(comparar([], hecho, '2030-05-01T00:00', 'b').borrar).toEqual([])
  })
  it('lee la marca del último dispositivo', () => {
    const marca = {dispositivo: 'a', tipo: 'móvil', plan: 'p', nombre: 'Plan {1}', cuando: 1}
    expect(esDeCompas(escribirMarca(marca))).toBe(true)
    expect(leerMarca(escribirMarca(marca))).toEqual(marca)
  })
})
