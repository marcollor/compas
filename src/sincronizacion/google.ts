// Acceso a Google desde el navegador. El permiso vive solo en memoria.
import {aEventos, comparar, escribirMarca, esDeCompas, leerMarca, type Actividad, type Marca} from './eventos'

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

async function llamar(token: string, metodo: string, ruta: string, cuerpo?: unknown): Promise<any> {
  for (let intento = 0; ; intento++) {
    const r = await fetch(API + ruta, {method: metodo, headers: {Authorization: 'Bearer ' + token, ...(cuerpo ? {'Content-Type': 'application/json'} : {})}, body: cuerpo ? JSON.stringify(cuerpo) : undefined})
    if (r.ok) return r.status === 204 ? null : r.json()
    const detalle = await r.json().catch(() => null)
    const motivo: string = detalle?.error?.errors?.[0]?.reason ?? ''
    if (intento < 5 && (r.status === 429 || r.status >= 500 || /rateLimit/i.test(motivo))) {
      await new Promise(ok => setTimeout(ok, 1000 * 2 ** intento))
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
export async function preparar(token: string, actividades: Actividad[], zona: string, ahora: string) {
  const lista = await listar(token, 'users/me/calendarList?maxResults=250')
  const cuenta: string = lista.find(c => c.primary)?.id ?? 'desconocida'
  const calendario = lista.find(c => c.accessRole === 'owner' && esDeCompas(c.description))
  const actuales = calendario ? await listar(token, de(calendario.id) + '/events?maxResults=2500&showDeleted=true&privateExtendedProperty=compas%3D1') : []
  return {
    cuenta,
    calendario: calendario?.id as string | undefined,
    marca: calendario ? leerMarca(calendario.description) : null,
    ...comparar(await aEventos(actividades, zona), actuales, ahora),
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
  for (const e of cambios.crear) {
    try { await llamar(token, 'POST', eventos, e) }
    catch (error: any) {
      if (error.estado !== 409) throw error
      await llamar(token, 'PUT', eventos + '/' + e.id, e)
    }
    paso()
  }
  for (const e of cambios.cambiar) { await llamar(token, 'PUT', eventos + '/' + e.id, e); paso() }
  for (const borrado of cambios.borrar) {
    try { await llamar(token, 'DELETE', eventos + '/' + borrado) }
    catch (error: any) { if (error.estado !== 410) throw error }
    paso()
  }
}
