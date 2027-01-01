import {estado} from '../estado'
import {syncEntries} from '../intercambio/exportar-ics'
import {btn} from '../interfaz/dialogo'
import {esc} from '../modelo/utiles'
import {upToDate} from '../pantallas/principal'
import {sinMarcar} from '../planificador/hoy'
import {ID_CLIENTE} from './config'
import {aplicar,cargarGoogle,pedirPermiso,preparar} from './google'

const WEB='https://marcollor.github.io/compas/'
let ocupado=false

function dispositivo(){
 let id=localStorage.compasDispositivo
 if(!id)localStorage.compasDispositivo=id=crypto.randomUUID()
 return {dispositivo:id,tipo:/Android|iPhone|iPad|Mobile/.test(navigator.userAgent)?'móvil':'ordenador'}
}
const cuantas=(n,una,varias)=>n+' '+(n===1?una:varias)
const resumen=c=>cuantas(c.crear.length,'nueva','nuevas')+', '+cuantas(c.cambiar.length,'cambiada','cambiadas')+' y '+cuantas(c.borrar.length,'borrada','borradas')

function mostrar(cuerpo,accion,alPulsar){
 editor.innerHTML='<h2>Google Calendar</h2>'+cuerpo+'<div class=formActions>'+btn('Cerrar','popup.close()')+(accion?' <button type=button class=on id=syncAction>'+accion+'</button>':'')+'</div>'
 editor.onsubmit=e=>e.preventDefault()
 if(accion)editor.querySelector('#syncAction').onclick=alPulsar
 if(!popup.open)popup.showModal()
}
function bloquear(si){
 ocupado=si
 editor.querySelectorAll('button').forEach(b=>b.disabled=si)
}

export async function syncGoogle(){
 if(ocupado)return
 if(location.protocol==='file:')return mostrar('<p>Google no permite sincronizar desde un archivo abierto con doble clic. Exporta el plan (.json), ábrelo en <a href="'+WEB+'" target=_blank rel=noopener>la versión web</a> con «Importar plan» y sincroniza allí.</p>')
 if(!ID_CLIENTE)return mostrar('<p>La sincronización todavía no está configurada: falta el ID de cliente de Google.</p>')
 mostrar('<p role=status>Conectando con Google…</p>')
 try{await cargarGoogle()}catch(e){return fallo(e)}
 if(popup.open)inicio()
}
function inicio(){
 mostrar('<p>Copia lo estudiado, las sesiones pendientes y los exámenes de «'+esc(estado.p.name)+'» al calendario «Compás» de la cuenta que elijas. Lo que cambies en Google se sobrescribe.</p>'+(estado.result.critical.length?'<p class=critical>Alerta crítica · El plan tiene incidencias. Revisa los avisos antes de sincronizar.</p>':''),'Elegir cuenta y sincronizar',conectar)
}
async function conectar(){
 // La petición a Google sale antes de cualquier espera, dentro del clic.
 const permiso=pedirPermiso(ID_CLIENTE)
 bloquear(true)
 try{
  const token=await permiso
  await upToDate()
  const zona=Intl.DateTimeFormat().resolvedOptions().timeZone
  const ahora=new Date().toLocaleString('sv-SE').slice(0,16).replace(' ','T')
  const plan={id:estado.activeId,nombre:estado.p.name}
  mostrar('<p role=status>Comparando con el calendario…</p>')
  bloquear(true)
  const cambios=await preparar(token,syncEntries(estado.p,[...sinMarcar(estado.p,ahora.slice(0,10)),...estado.result.blocks]),zona,ahora,
   // nombre e inicio viajan con el .json: el mismo plan en otro dispositivo es el mismo registro
   estado.p.name+'|'+estado.p.start)
  bloquear(false)
  revisar(token,cambios,plan,zona)
 }catch(e){fallo(e)}
}
// Pregunta antes de crear el calendario o de sustituir lo que envió otro dispositivo u otro plan.
function revisar(token,cambios,plan,zona){
 const {marca,calendario,cuenta}=cambios
 const yo=dispositivo()
 const total=cambios.crear.length+cambios.cambiar.length+cambios.borrar.length
 const cabecera='<p>Cuenta: <b>'+esc(cuenta)+'</b></p>'
 let aviso=''
 if(!calendario)aviso='<p>Se creará el calendario «Compás» en esta cuenta, con '+cuantas(cambios.crear.length,'evento','eventos')+'. Comprueba que es la cuenta que quieres usar para Compás.</p>'
 else if(!total)return mostrar(cabecera+'<p role=status>El calendario ya está al día.</p>')
 else if(marca?.dispositivo!==yo.dispositivo||marca?.plan!==plan.id)
  aviso='<p class=warn>La última sincronización fue '+(!marca?'de origen desconocido':(marca.dispositivo===yo.dispositivo?'desde este dispositivo':'desde otro dispositivo ('+esc(marca.tipo)+')')+', con el plan «'+esc(marca.nombre)+'», el '+esc(new Date(marca.cuando).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'})))+'. Si continúas, el calendario quedará como el plan abierto aquí: '+resumen(cambios)+'.'+(cambios.hechasBorradas?' <b>Se borrarán '+cuantas(cambios.hechasBorradas,'registro','registros')+' de estudio hecho que no están en este plan.</b>':'')+'</p>'
 const escribir=async()=>{
  mostrar(cabecera+'<p role=status id=syncProgress>Escribiendo en el calendario…</p>')
  bloquear(true)
  try{
   await aplicar(token,cambios,{...yo,plan:plan.id,nombre:plan.nombre,cuando:Date.now()},zona,(n,t)=>{const p=editor.querySelector('#syncProgress');if(p)p.textContent='Escribiendo en el calendario… '+n+' de '+t})
   bloquear(false)
   mostrar(cabecera+'<p role=status>Listo: '+resumen(cambios)+'.</p>'+(calendario?'':'<p>Para verlo en tu cuenta habitual sin editarlo: en <a href="https://calendar.google.com/calendar/u/0/r/settings" target=_blank rel=noopener>los ajustes de Google Calendar</a> de esta cuenta, abre «Compás» y compártelo con tu otra cuenta con «Ver todos los detalles».</p>'))
  }catch(e){fallo(e,' Puede haber quedado a medias: vuelve a sincronizar.')}
 }
 if(aviso)mostrar(cabecera+aviso,calendario?'Actualizar calendario':'Crear calendario',escribir)
 else escribir()
}
function fallo(error,extra=''){
 bloquear(false)
 mostrar('<p class=warn role=alert>'+esc(error.message)+extra+'</p>','Reintentar',()=>{syncGoogle()})
}
// Escape no cierra el diálogo mientras se escribe.
export function iniciarSincronizacion(){
 popup.addEventListener('cancel',e=>{if(ocupado)e.preventDefault()})
}
