import './estilos/base.css'
import './estilos/controles.css'
import './estilos/inicio.css'
import './estilos/pantallas.css'
import {initialize} from './almacenamiento/biblioteca'
import {load} from './almacenamiento/carga'
import {resetHistory} from './almacenamiento/historial'
import {estado} from './estado'
import {activityNames,normalizePlan} from './modelo/plan'
import {options} from './pantallas/inicio'
import {publicar} from './puente'
import {iniciarSincronizacion} from './sincronizacion/dialogo'
import {registrarPwa} from './pwa/registrar'
import {iniciarHistorial} from './almacenamiento/historial'
import {iniciarBiblioteca} from './almacenamiento/biblioteca'
import {iniciarAsistente} from './pantallas/asistente'
import {iniciarCronometro} from './seguimiento/cronometro'
import {iniciarEstadisticas} from './estadisticas/estadisticas'
import {iniciarEscala} from './calendario/escala'
import {iniciarFechas} from './calendario/fechas'
import {iniciarArrastre} from './calendario/arrastre'
import {iniciarColorHoy} from './calendario/color-hoy'
import {iniciarVista} from './calendario/vista'
import {iniciarPresupuesto} from './pantallas/presupuesto'
import {iniciarPrincipal} from './pantallas/principal'
import {iniciarImportarJson} from './intercambio/importar-json'

// Mismo orden de arranque que la aplicación de un solo archivo.
publicar()
 estado.p=load()
 estado.tab=0
 estado.week=0
 estado.types=activityNames(estado.p)
iniciarHistorial()
normalizePlan(estado.p)
iniciarBiblioteca()
iniciarAsistente()
iniciarCronometro()
iniciarEstadisticas()
iniciarEscala()
iniciarFechas()
iniciarArrastre()
iniciarColorHoy()
iniciarVista()
iniciarPresupuesto()
iniciarPrincipal()
iniciarImportarJson()
iniciarSincronizacion()
resetHistory()
options()
estado.ready=initialize()
registrarPwa()
