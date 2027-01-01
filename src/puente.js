// Los botones generados como texto HTML llaman a funciones por su nombre global.
// Aquí se publica, de forma explícita, la única superficie que necesitan.
import {library,manualSave} from './almacenamiento/biblioteca'
import {syncGoogle} from './sincronizacion/dialogo'
import {backup,snoozeBackup} from './almacenamiento/copias'
import {captureBudget,restorePlan} from './almacenamiento/historial'
import {newTime,openSlot} from './calendario/arrastre'
import {resetScale} from './calendario/escala'
import {changeSpan,shiftDate,todayISO} from './calendario/fechas'
import {inspectEntry,moveCalendar,switchCalendar} from './calendario/vista'
import {pickRange} from './estadisticas/estadisticas'
import {estado} from './estado'
import {importAvailability} from './intercambio/disponibilidad'
import {exportCalendar} from './intercambio/exportar-ics'
import {settings} from './pantallas/ajustes'
import {wizardBack,wizardNext} from './pantallas/asistente'
import {setup,subject} from './pantallas/examenes'
import {removeSlot,slot} from './pantallas/huecos'
import {choosePlan,createPlan,deletePlan,goHome} from './pantallas/inicio'
import {appendBudgetRow,generateQueue,leaveBudget,refreshBudget,stepReview} from './pantallas/presupuesto'
import {navigate,planningStart,render,setShortage} from './pantallas/principal'
import {toggleYesterday} from './pantallas/hoy'
import {dropTimer,startTimer,stopTimer,toggleTimer} from './seguimiento/cronometro'
import {addStudy,blockDays,correctLog,finish,quickDone,reorganizeToday,replanNow,skipBlock,studyInstead,unblockDay,unskip} from './seguimiento/registro'

export function publicar(){
 Object.assign(window,{addStudy,appendBudgetRow,backup,blockDays,captureBudget,changeSpan,choosePlan,correctLog,createPlan,deletePlan,dropTimer,exportCalendar,finish,generateQueue,goHome,importAvailability,inspectEntry,leaveBudget,library,manualSave,moveCalendar,navigate,newTime,openSlot,pickRange,planningStart,quickDone,refreshBudget,removeSlot,render,reorganizeToday,replanNow,resetScale,restorePlan,setShortage,settings,setup,shiftDate,skipBlock,slot,snoozeBackup,startTimer,stepReview,stopTimer,studyInstead,subject,switchCalendar,syncGoogle,todayISO,toggleTimer,toggleYesterday,unblockDay,unskip,wizardBack,wizardNext})
 for(const k of ["activeId","calendarMode","cursor","focusDay","monthly"])
  Object.defineProperty(window,k,{configurable:true,get:()=>estado[k],set:v=>{estado[k]=v}})
}
