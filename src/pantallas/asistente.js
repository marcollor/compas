import {save} from '../almacenamiento/biblioteca'
import {estado} from '../estado'
import {clock} from '../modelo/utiles'
import {goHome,options} from './inicio'
import {generateQueue,leaveBudget} from './presupuesto'
import {forgetPlan,planningStart,upToDate} from './principal'

export const phases=['Exámenes','Disponibilidad','Presupuesto de horas']
export function drawSteps(){
 options()
 steps.hidden=walk.hidden=!estado.wizard
 tabs.hidden=estado.wizard
 summaryBar.hidden=estado.wizard||estado.tab>3
 summaryBar.classList.toggle('slim',estado.tab===3)
 stats.hidden=true
 if(!estado.wizard)return
 steps.innerHTML='<div>'+phases.map((_,i)=>'<i class="'+(i<=estado.tab?'active':'')+'"></i>').join('')+'</div><b>PASO '+(estado.tab+1)+' DE 3</b><h2>'+phases[estado.tab]+'</h2>'+['Puedes cambiar el nombre y la fecha de inicio en «Editar plan».','Marca las franjas en las que puedes estudiar.','Escribe un tema y reserva las horas que quieres dedicarle.'][estado.tab]
 walk.innerHTML='<button onclick="wizardBack()">'+(estado.tab?'← Atrás':'Salir al inicio')+'</button><button class=on onclick="wizardNext()">'+(estado.tab===2?'Generar calendario →':'Siguiente →')+'</button>'
}
export function wizardBack(){
 if(!estado.tab)return goHome()
 if(!leaveBudget())return
 estado.tab--
 save()
 window.scrollTo(0,0)
}
export function wizardNext(){
 if(estado.tab===2)return generateQueue()
 if(!estado.p.subjects.length)return alert('Añade al menos un examen.')
 if(estado.p.subjects.some(s=>s.end.slice(0,10)<estado.p.start))return alert('Revisa los exámenes anteriores al inicio del plan.')
 if(estado.tab===1&&!estado.p.slots.some(([d,a])=>d>=planningStart()&&estado.p.subjects.some(s=>d+'T'+clock(a)<s.end)))return alert('Añade una franja desde hoy o desde el inicio del plan y antes de algún examen.')
 estado.tab++
 save()
 window.scrollTo(0,0)
}
export function finishWizard(){
 forgetPlan()
 loading.showModal()
 setTimeout(async()=>{
  try{
   estado.wizard=false
   estado.tab=3
   const first=planningStart()
   estado.cursor=estado.p.slots.map(x=>x[0]).filter(d=>d>=first).sort()[0]||first
   save()
   await upToDate()
   window.scrollTo(0,0)
  }finally{loading.close()}
 },550)
}
// Se llama una vez desde main.js.
export function iniciarAsistente(){
loading.oncancel=e=>e.preventDefault()
}
