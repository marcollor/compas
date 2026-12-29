// Convierte las actividades del plan en eventos de Google y decide qué escribir.
// Sin red ni pantalla.
import {clock,day} from '../modelo/utiles'

export interface Actividad {id: string, d: string, a: number, b: number, name: string, description: string}
export interface Evento {
  id: string
  status: string
  summary: string
  description: string
  start: {dateTime: string, timeZone: string}
  end: {dateTime: string, timeZone: string}
  extendedProperties: {private: {compas: string, huella: string, fin: string}}
}

// Google admite como identificador 0-9 y a-v: el hexadecimal sirve.
async function resumen(texto: string) {
  const bytes = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('')
}
const momento = (d: string, m: number) => day(d, Math.floor(m / 1440)) + 'T' + clock(m % 1440)

/** El identificador depende de día, hora y asignatura: repetir la sincronización no duplica. */
export function aEventos(actividades: Actividad[], zona: string): Promise<Evento[]> {
  return Promise.all(actividades.map(async x => {
    const inicio = momento(x.d, x.a), fin = momento(x.d, x.b)
    return {
      id: await resumen('compas|' + x.id),
      status: 'confirmed',
      summary: x.name,
      description: x.description,
      start: {dateTime: inicio + ':00', timeZone: zona},
      end: {dateTime: fin + ':00', timeZone: zona},
      extendedProperties: {private: {compas: '1', huella: await resumen(JSON.stringify([inicio, fin, zona, x.name, x.description])), fin}},
    }
  }))
}

/** `ahora` es AAAA-MM-DDTHH:MM local. Lo que ya terminó no se borra. */
export function comparar(deseados: Evento[], actuales: any[], ahora: string) {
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
  const borrar: string[] = actuales
    .filter(e => e.status !== 'cancelled' && !quedan.has(e.id) && (e.extendedProperties?.private?.fin ?? '') > ahora)
    .map(e => e.id)
  return {crear, cambiar, borrar}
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
