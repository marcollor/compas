import Trabajador from './trabajador?worker&inline'
import {plan} from './optimizar'

export const WAIT=2000

// Un canal espera a que dejen de llegar cambios y calcula solo el último.
// Si llega otro mientras calcula, abandona el anterior.
export function channel(){
 let worker,timer,pending
 function stop(){
  clearTimeout(timer)
  worker?.terminate()
  worker=null
 }
 function run(){
  clearTimeout(timer)
  const job=pending
  if(!job||job.running)return
  job.running=true
  const data=job.data()
  if(!data){pending=null;return job.done()}
  const finish=(error,result)=>{
   if(pending!==job)return
   stop()
   job.done(error,result)
  }
  // Si el navegador no permite el trabajador, se calcula en la propia página.
  const here=()=>{
   if(pending!==job)return
   worker?.terminate()
   worker=null
   timer=setTimeout(()=>{
    let result
    try{result=plan(data.p,data.today,data.options)}
    catch(error){return finish(error)}
    finish(null,result)
   },30)
  }
  try{
   worker=new Trabajador()
   worker.onmessage=e=>finish(e.data.error&&Error(e.data.error),e.data.result)
   worker.onerror=e=>{e.preventDefault();here()}
   worker.postMessage(data)
  }catch{here()}
 }
 return {
  get key(){return pending?.key},
  start(key,delay,data,done){
   stop()
   pending={key,data,done}
   timer=setTimeout(run,delay)
  },
  flush(){if(pending&&!pending.running)run()},
  cancel(){stop();pending=null},
  // El resultado ya se ha usado; la clave deja de estar pendiente.
  clear(){pending=null}
 }
}
