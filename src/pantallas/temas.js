import {save} from '../almacenamiento/biblioteca'
import {estado} from '../estado'
import {field,form,num} from '../interfaz/dialogo'
import {budgetTypes} from '../modelo/plan'
import {esc,h,sum} from '../modelo/utiles'
import {intervals,reviewLength,splitReviews} from '../planificador/repasos'

export function task(s,id){
 let t=estado.p.tasks.find(x=>x.id===id)
 let done=sum(estado.p.log.filter(l=>l.id===id).map(l=>l.m))
 let locked=done>0
 let options=estado.types.map((v,k)=>!v?'':'<option value='+k+' '+(k===(t?.type??1)?'selected':'')+'>'+v+'</option>').join('')
 form('Actividad · '+estado.p.subjects[s].name,(locked?'<p>'+esc(t.topic)+' · '+estado.types[t.type]+' · '+h(done)+' realizadas y bloqueadas</p>':field('Tema',t?.topic||'')+'<label>Actividad <select>'+options+'</select></label>')+'<label>Minutos totales '+num(t?.m||60,done||1)+'</label><small>Intervalos de repaso en Configuración → Repasos.</small>',values=>{
 let topic=locked?t.topic:values.shift().trim(),type=locked?t.type:+values.shift()
 if(!topic)return false
 let data={id:id??Math.max(-1,...estado.p.tasks.map(x=>x.id))+1,s,topic,type,m:+values[0],gap:0}
 if(t)Object.assign(t,data)
 else estado.p.tasks.push(data)
 })
}
export function addTopic(s){
 form('Presupuesto por tema',field('Tema','')+'<p>Minutos por actividad</p>'+budgetTypes(estado.p).map(type=>'<label>'+num(type===4?intervals(estado.p).length*reviewLength(estado.p):type<=2?60:0,0)+' '+estado.types[type]+'</label>').join(''),([topic,...values])=>{
 let id=Math.max(-1,...estado.p.tasks.map(t=>t.id))+1
 values.forEach((v,i)=>{if(+v)estado.p.tasks.push({id:id++,topic,s,type:budgetTypes(estado.p)[i],m:+v,gap:0})});splitReviews(estado.p)
 })
}
export function drop(id){
 if(!estado.p.log.some(l=>l.id===id)&&confirm('¿Quitar esta actividad del presupuesto?')){estado.p.tasks=estado.p.tasks.filter(t=>t.id!==id);save()}
}
