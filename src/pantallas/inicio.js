import {library,save,transact} from '../almacenamiento/biblioteca'
import {resetHistory} from '../almacenamiento/historial'
import {estado} from '../estado'
import {blankPlan,normalizePlan} from '../modelo/plan'
import {esc,label} from '../modelo/utiles'
import {leaveBudget,refreshBudget} from './presupuesto'
import {planningStart,render} from './principal'

export function listPlans(){
 plans.replaceChildren()
 const sorted=[...library.values()].sort((a,b)=>b.time-a.time)
 for(const item of sorted){
  const button=document.createElement('button'),data=item.data
  button.className='planCard'
  button.innerHTML='<span>'+(item.failed?'Sin guardar':item.step!=null?'Borrador · Paso '+(item.step+1)+' de 3':'Abrir plan')+' →</span><b>'+esc(data.name)+'</b><small>'+data.subjects.length+' '+(data.subjects.length===1?'examen':'exámenes')+' · Inicio '+label(data.start)+' '+data.start.slice(0,4)+'</small>'
  button.onclick=()=>openPlan(item)
  const card=document.createElement('div'),remove=document.createElement('button')
  card.className='savedPlan'
  remove.className='deletePlan'
  remove.textContent='Borrar'
  remove.setAttribute('aria-label','Borrar '+data.name)
  remove.onclick=()=>deletePlan(item,card)
  card.append(button,remove)
  plans.append(card)
 }
 if(!sorted.length)plans.textContent='Aquí aparecerán tus planes y borradores.'
 storageNote.textContent=estado.database?'Los planes se guardan en este navegador. Exporta una copia para llevarla a otro dispositivo.':'Base de datos no disponible. Se intentará guardar en el almacenamiento del navegador.'
}
export async function deletePlan(item,card){
 if(!item)return
 if(!confirm('¿Borrar «'+item.data.name+'» de este navegador? Se eliminará su progreso. Esta acción no se puede deshacer.'))return
 const controls=card?card.querySelectorAll('button'):[]
 const topBar=document.getElementById('top')
 if(!card)workspace.inert=topBar.inert=true
 controls.forEach(button=>button.disabled=true)
 try{
  if(item.id==='legacy'){
   // Evita volver a importar el plan sin borrar otra versión antigua distinta.
   localStorage.compasLegacyDeleted='1'
   localStorage.removeItem(localStorage.estudioV2?'estudioV2':'estudioPlan')
  }
  localStorage.removeItem('compas:'+item.id)
  if(estado.database)await transact('delete',item.id)
  library.delete(item.id)
  if(estado.activeId===item.id){
   estado.tab=0
   resetHistory()
   showHome()
  }else listPlans()
 }catch{
  controls.forEach(button=>button.disabled=false)
  alert('No se pudo completar el borrado. Vuelve a intentarlo.')
 }finally{
  if(!card)workspace.inert=topBar.inert=false
 }
}
export function options(){
 document.querySelectorAll('[data-plan]').forEach(x=>x.hidden=workspace.hidden)
 exportIcs.hidden=workspace.hidden||estado.wizard||estado.tab!==3
}
export function goHome(){
 if(workspace.hidden||!leaveBudget())return
 showHome()
}
export function showHome(){
 clearTimeout(refreshBudget.timer)
 workspace.hidden=true
 home.hidden=false
 estado.activeId=null
 estado.wizard=false
 options()
 listPlans()
 window.scrollTo(0,0)
}
export function choosePlan(){
 if(workspace.hidden||leaveBudget())upload.click()
}
export function openPlan(item,fresh=false,calculation=null){
 estado.activeId=item.id
 estado.p=JSON.parse(JSON.stringify(item.data))
 normalizePlan(estado.p)
 estado.wizard=item.step!=null
 estado.tab=item.step??(estado.p.tasks.length?(fresh?3:4):0)
 estado.focusDay=estado.cursor=planningStart()
 estado.calendarMode=innerWidth<=720?'three':'week'
 estado.monthly=false
 estado.week=0
 estado.lastCritical=''
 estado.plannedInput=null
 estado.importedCalculation=calculation
 home.hidden=true
 workspace.hidden=false
 message.textContent=item.failed?'No se pudo guardar. Exporta una copia.':''
 resetHistory()
 if(fresh)save()
 else render()
 window.scrollTo(0,0)
}
export async function createPlan(){
 await estado.ready
 if(!workspace.hidden&&!leaveBudget())return
 const data=blankPlan()
 data.name='Plan '+(library.size+1)
 openPlan({id:crypto.randomUUID(),data,step:0},true)
}
