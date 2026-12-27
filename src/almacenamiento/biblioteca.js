import {readStoredPlan} from './carga'
import {recordChange} from './historial'
import {estado} from '../estado'
import {listPlans} from '../pantallas/inicio'
import {applyCounts,generateQueue} from '../pantallas/presupuesto'
import {render} from '../pantallas/principal'

export const library=new Map()
export function transact(method,value){
 return new Promise((resolve,reject)=>{
  const tx=estado.database.transaction('plans',method==='getAll'?'readonly':'readwrite')
  const store=tx.objectStore('plans')
  const req=method==='getAll'?store.getAll():store[method](value)
  tx.oncomplete=()=>resolve(req.result)
  tx.onabort=()=>reject(tx.error)
 })
}
export async function initialize(){
 try{
  estado.database=await new Promise((resolve,reject)=>{
   const request=indexedDB.open('CompasEstudio',1)
   request.onupgradeneeded=()=>request.result.createObjectStore('plans',{keyPath:'id'})
   request.onsuccess=()=>resolve(request.result)
   request.onerror=()=>reject(request.error)
  })
  for(const item of await transact('getAll'))library.set(item.id,item)
 }catch{estado.database=null}
 try{
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith('compas:'))){
   const item=readStoredPlan(key)
   if(!library.has(item.id)||library.get(item.id).time<item.time)library.set(item.id,item)
  }
  if(!library.has('legacy')&&!localStorage.compasLegacyDeleted&&(localStorage.estudioV2||localStorage.estudioPlan)){
   const item={id:'legacy',data:estado.p,time:0,step:null}
   library.set(item.id,item)
   if(estado.database)await transact('put',item)
  }
 }catch{}
 listPlans()
}
export async function persist(){
 const version=++estado.revision
 const item={id:estado.activeId,time:Date.now(),data:JSON.parse(JSON.stringify(estado.p)),step:estado.wizard?estado.tab:null}
 library.set(estado.activeId,item)
 message.textContent='Guardando…'
 try{
  if(estado.database)await transact('put',item)
  else localStorage.setItem('compas:'+item.id,JSON.stringify(item))
 }catch{item.failed=true}
 if(version!==estado.revision||item.id!==estado.activeId)return
 message.textContent=item.failed?'No se pudo guardar. Exporta una copia.':'Guardado en este navegador · '+new Date().toLocaleTimeString('es-ES')
 if(!estado.planHistory.current.rows){
  modeHint.textContent=message.textContent
  modeHint.classList.toggle('unsaved',!!item.failed)
 }
}
export function manualSave(){
 if(estado.tab===2){
  const draft=generateQueue(true)
  if(!draft)return alert('Completa los temas y revisa las horas antes de guardar.')
  applyCounts()
  estado.p.tasks=draft
 }
 save()
}
export function save(track=true){
 if(track)recordChange()
 persist()
 render()
}
// Se llama una vez desde main.js.
export function iniciarBiblioteca(){
 estado.wizard=false
 estado.revision=0
}
