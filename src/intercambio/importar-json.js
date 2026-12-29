import {estado} from '../estado'
import {activityNames,migrate,normalizePlan} from '../modelo/plan'
import {day} from '../modelo/utiles'
import {openPlan} from '../pantallas/inicio'
import {upToDate} from '../pantallas/principal'

// Se llama una vez desde main.js.
export function iniciarImportarJson(){
upload.onchange=async()=>{
 try{
 let data=JSON.parse(await upload.files[0].text())
 let candidate=data.q?migrate(data):data
 const dateOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&day(d,0)===d
 if(!dateOK(candidate.start)||typeof candidate.name!=='string'||
    !candidate.subjects.every(s=>typeof s.name==='string'&&dateOK(s.end.slice(0,10))&&/^T([01]\d|2[0-3]):[0-5]\d$/.test(s.end.slice(10)))||
    !candidate.slots.every(([d,a,b])=>dateOK(d)&&Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<b&&b<=1440)||
    !candidate.tasks.every(t=>typeof t.topic==='string'&&Number.isInteger(t.s)))throw Error()
 normalizePlan(candidate)
 if(!candidate.tasks.every(t=>candidate.subjects[t.s]&&Number.isInteger(t.m)&&t.m>0&&activityNames(candidate)[t.type])||!candidate.log.every(l=>candidate.tasks.some(t=>t.id===l.id)))throw Error()
 await estado.ready
 loading.showModal()
 await new Promise(resolve=>setTimeout(resolve,80))
 openPlan({id:crypto.randomUUID(),data:candidate,step:null},true)
 await upToDate()
 }catch{alert('Archivo incompatible.')}
 finally{loading.close()}
 upload.value=''
}
}
