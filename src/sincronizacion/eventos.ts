// Convierte las actividades del plan en eventos de Google y decide qué escribir.
// Sin red ni pantalla.
import {clock,day} from '../modelo/utiles'

export interface Actividad {id: string, d: string, a: number, b: number, name: string, description: string, tipo?: 'hecho' | 'examen'}
export interface Evento {
  id: string
  status: string
  summary: string
  description: string
  start: {dateTime: string, timeZone: string}
  end: {dateTime: string, timeZone: string}
  reminders: {useDefault: boolean, overrides: {method: string, minutes: number}[]}
  extendedProperties: {private: {compas: string, huella: string, fin: string, tipo: string, plan: string}}
}

// Google admite como identificador 0-9 y a-v: el hexadecimal sirve.
export async function resumen(texto: string) {
  const bytes = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('')
}
const momento = (d: string, m: number) => day(d, Math.floor(m / 1440)) + 'T' + clock(m % 1440)

/** El identificador depende de día, hora y asignatura: repetir la sincronización no duplica.
 *  `plan` distingue el registro de un plan del de otro. */
export function aEventos(actividades: Actividad[], zona: string, plan = ''): Promise<Evento[]> {
  return Promise.all(actividades.map(async x => {
    const inicio = momento(x.d, x.a), fin = momento(x.d, x.b)
    const tipo = x.tipo ?? 'sesion'
    // Aviso al empezar. Google los guarda por cuenta: solo suenan en la que es dueña del calendario.
    const avisos = tipo === 'hecho' ? [] : [{method: 'popup', minutes: 0}]
    const contenido = [inicio, fin, zona, x.name, x.description, ...(tipo === 'hecho' ? [plan] : [avisos])]
    return {
      id: await resumen('compas|' + x.id),
      status: 'confirmed',
      summary: x.name,
      description: x.description,
      start: {dateTime: inicio + ':00', timeZone: zona},
      end: {dateTime: fin + ':00', timeZone: zona},
      reminders: {useDefault: false, overrides: avisos},
      extendedProperties: {private: {compas: '1', huella: await resumen(JSON.stringify(contenido)), fin, tipo, plan}},
    }
  }))
}

/** El calendario refleja las sesiones pendientes del plan y guarda lo ya estudiado.
 *  `ahora` es AAAA-MM-DDTHH:MM local. */
export function comparar(deseados: Evento[], actuales: any[], ahora: string, plan = '') {
  const antes = new Map(actuales.map(e => [e.id, e]))
  const quedan = new Set(deseados.map(e => e.id))
  const crear: Evento[] = [], cambiar: Evento[] = []
  for (const evento of deseados) {
    const previo = antes.get(evento.id)
    if (!previo) crear.push(evento)
    // Un evento borrado conserva su identificador: se recupera, no se crea.
    else if (previo.status === 'cancelled') cambiar.push(evento)
    else if (previo.extendedProperties?.private?.huella !== evento.extendedProperties.private.huella) cambiar.push(evento)
  }
  const sobran = actuales.filter(e => {
    if (e.status === 'cancelled' || quedan.has(e.id)) return false
    const x = e.extendedProperties?.private ?? {}
    // El registro de otro plan se conserva; los exámenes que ya pasaron, también.
    if (x.tipo === 'hecho') return x.plan === plan
    if (x.tipo === 'examen' || e.summary?.includes(' Examen · ')) return (x.fin ?? '') > ahora
    return true
  })
  return {crear, cambiar, borrar: sobran.map(e => e.id as string), hechasBorradas: sobran.filter(e => e.extendedProperties?.private?.tipo === 'hecho').length}
}

/** Quién escribió por última vez; va en la descripción del calendario. */
export interface Marca {dispositivo: string, tipo: string, plan: string, nombre: string, cuando: number}
const PREFIJO = 'compas-sync:'
export const esDeCompas = (descripcion?: string) => !!descripcion?.includes(PREFIJO)
export const escribirMarca = (marca: Marca) =>
  'Sesiones de estudio que escribe Compás. Los cambios hechos aquí se sobrescriben.\n' + PREFIJO + JSON.stringify(marca)
export function leerMarca(descripcion = ''): Marca | null {
  try { return JSON.parse(descripcion.slice(descripcion.indexOf(PREFIJO) + PREFIJO.length)) } catch { return null }
}
