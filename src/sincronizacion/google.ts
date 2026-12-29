// Acceso a Google desde el navegador. El permiso vive solo en memoria.
import {aEventos, comparar, escribirMarca, esDeCompas, leerMarca, resumen, type Actividad, type Marca} from './eventos'

const PERMISOS = ['https://www.googleapis.com/auth/calendar.app.created', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly']
const API = 'https://www.googleapis.com/calendar/v3/'
declare const google: any

let carga: Promise<void> | null = null
export function cargarGoogle() {
  carga ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.onload = () => resolve()
    s.onerror = () => { carga = null; s.remove(); reject(new Error('No se pudo conectar con Google. Comprueba la conexión.')) }
    document.head.append(s)
  })
  return carga
}

/** Debe llamarse directamente desde un clic, o el navegador bloquea la ventana. */
export function pedirPermiso(cliente: string): Promise<string> {
  return new Promise((resolve, reject) => {
    google.accounts.oauth2.initTokenClient({
      client_id: cliente,
      scope: PERMISOS.join(' '),
      callback: (r: any) => {
        if (r.error) reject(new Error('Google no ha dado el permiso (' + r.error + ').'))
        else if (!google.accounts.oauth2.hasGrantedAllScopes(r, ...PERMISOS)) reject(new Error('Faltan permisos: marca todas las casillas al autorizar.'))
        else resolve(r.access_token)
      },
      error_callback: (e: any) => reject(new Error(e.type === 'popup_failed_to_open' ? 'El navegador ha bloqueado la ventana de Google.' : 'Se cerró la ventana de Google sin terminar.')),
    }).requestAccessToken({prompt: 'select_account'})
  })
}

// Google admite 600 peticiones por minuto y usuario. Si avisa de que van demasiadas, esperan todas.
const A_LA_VEZ = 6, REINTENTOS = 7
let pausa: Promise<unknown> = Promise.resolve()
const esperar = (ms: number) => new Promise(ok => setTimeout(ok, ms))

async function llamar(token: string, metodo: string, ruta: string, cuerpo?: unknown): Promise<any> {
  for (let intento = 0; ; intento++) {
    await pausa
    const r = await fetch(API + ruta, {method: metodo, headers: {Authorization: 'Bearer ' + token, ...(cuerpo ? {'Content-Type': 'application/json'} : {})}, body: cuerpo ? JSON.stringify(cuerpo) : undefined})
    if (r.ok) return r.status === 204 ? null : r.json()
    const detalle = await r.json().catch(() => null)
    const motivo: string = detalle?.error?.errors?.[0]?.reason ?? ''
    const demasiadas = r.status === 429 || /rateLimit/i.test(motivo)
    if (intento < REINTENTOS && (demasiadas || r.status >= 500)) {
      const espera = Math.min(32000, 1000 * 2 ** intento) + Math.random() * 1000
      if (demasiadas) pausa = Promise.all([pausa, esperar(espera)])
      else await esperar(espera)
      continue
    }
    throw Object.assign(new Error('Google respondió ' + r.status + (detalle?.error?.message ? ': ' + detalle.error.message : '')), {estado: r.status})
  }
}
async function listar(token: string, ruta: string) {
  const todo: any[] = []
  let pagina = ''
  do {
    const r = await llamar(token, 'GET', ruta + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''))
    todo.push(...r.items ?? [])
    pagina = r.nextPageToken ?? ''
  } while (pagina)
  return todo
}
const de = (id: string) => 'calendars/' + encodeURIComponent(id)

/** Lee la cuenta y prepara los cambios, sin escribir nada. */
export async function preparar(token: string, actividades: Actividad[], zona: string, ahora: string, plan: string) {
  const lista = await listar(token, 'users/me/calendarList?maxResults=250')
  const cuenta: string = lista.find(c => c.primary)?.id ?? 'desconocida'
  const calendario = lista.find(c => c.accessRole === 'owner' && esDeCompas(c.description))
  const actuales = calendario ? await listar(token, de(calendario.id) + '/events?maxResults=2500&showDeleted=true&privateExtendedProperty=compas%3D1') : []
  const clave = await resumen(plan)
  return {
    cuenta,
    calendario: calendario?.id as string | undefined,
    marca: calendario ? leerMarca(calendario.description) : null,
    ...comparar(await aEventos(actividades, zona, clave), actuales, ahora, clave),
  }
}
export type Cambios = Awaited<ReturnType<typeof preparar>>

export async function aplicar(token: string, cambios: Cambios, marca: Marca, zona: string, avance: (hechos: number, total: number) => void) {
  const description = escribirMarca(marca)
  let id = cambios.calendario
  // La marca va primero: si algo falla a medias, el otro dispositivo también avisa.
  if (id) await llamar(token, 'PATCH', de(id), {description})
  else {
    id = (await llamar(token, 'POST', 'calendars', {summary: 'Compás', description, timeZone: zona})).id as string
  }
  const eventos = de(id) + '/events'
  const total = cambios.crear.length + cambios.cambiar.length + cambios.borrar.length
  let hechos = 0
  const paso = () => avance(++hechos, total)
  // Cada tarea toca un evento distinto, así que pueden ir en paralelo.
  const tareas = [
    ...cambios.crear.map(e => async () => {
      try { await llamar(token, 'POST', eventos, e) }
      catch (error: any) {
        if (error.estado !== 409) throw error
        await llamar(token, 'PUT', eventos + '/' + e.id, e)
      }
    }),
    ...cambios.cambiar.map(e => async () => { await llamar(token, 'PUT', eventos + '/' + e.id, e) }),
    ...cambios.borrar.map(borrado => async () => {
      try { await llamar(token, 'DELETE', eventos + '/' + borrado) }
      catch (error: any) { if (error.estado !== 410) throw error }
    }),
  ]
  await enParalelo(tareas.map(tarea => async () => { await tarea(); paso() }), A_LA_VEZ)
}

/** Ante el primer error no empieza más, y termina cuando las que iban en curso han acabado. */
export async function enParalelo(tareas: (() => Promise<void>)[], aLaVez: number) {
  let siguiente = 0, fallo: unknown = null
  await Promise.all(Array.from({length: Math.min(aLaVez, tareas.length)}, async () => {
    while (!fallo && siguiente < tareas.length) {
      try { await tareas[siguiente++]() }
      catch (error) { fallo ??= error }
    }
  }))
  if (fallo) throw fallo
}
