// Calcula el plan fuera del hilo de la página, para que no se quede colgada.
import {plan} from './optimizar'

self.onmessage=(e: MessageEvent)=>{
 const {p,today,options}=e.data
 try{self.postMessage({result:plan(p,today,options)})}
 catch(err){self.postMessage({error:String(err)})}
}
