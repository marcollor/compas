import {save} from '../almacenamiento/biblioteca'
import {estado} from '../estado'
import {field,form,num} from '../interfaz/dialogo'
import {day} from '../modelo/utiles'
import {leaveBudget,loggedMinutes} from './presupuesto'
import {planningStart} from './principal'
import {examTime} from '../planificador/franjas'

export function setup(){
 if(!leaveBudget())return
 form('Editar plan',field('Nombre',estado.p.name)+field('Inicio',estado.p.start,'date'),([name,start])=>{
 if(!name.trim()){alert('Escribe un nombre para el plan.');return false}
 if(estado.wizard&&estado.p.subjects.some(s=>s.end.slice(0,10)<start)){alert('Revisa la fecha de inicio del plan.');return false}
 estado.p.name=name.trim();estado.p.start=start;estado.focusDay=estado.cursor=planningStart()
 })
}
export function subject(i){
 const s=estado.p.subjects[i]
 const date=s?.end||day(estado.p.start,14)+'T09:00'
 form('Examen',field('Asignatura',s?.name||'')+field('Fecha',date.slice(0,10),'date')+field('Hora de inicio',date.slice(11,16),'time')+'<label>Duración en minutos '+num(s?.duration??60)+'</label><p id=examPreview></p><small>El planificador reserva este intervalo aunque coincida con una franja disponible.</small>',([name,d,time,m])=>{
 if(!name.trim()||+m>1440){alert('Introduce la asignatura y una duración de entre 1 y 1440 minutos.');return false}
 const data={name:name.trim(),end:d+'T'+time,duration:+m}
 if(s)Object.assign(s,data)
 else estado.p.subjects.push(data)
 })
 if(s){
  const used=estado.p.tasks.filter(t=>t.s===i)
  const locked=used.some(t=>t.credit||loggedMinutes(t))
  editor.querySelector('.formActions').insertAdjacentHTML('beforebegin',locked?'<p>Hay avances registrados. Este examen se puede editar, pero no eliminar.</p>':' <button type=button class=danger>Eliminar examen</button>')
  if(!locked)editor.querySelector('.danger').onclick=()=>{
   if(!confirm('¿Eliminar '+s.name+' y sus temas?'))return
   estado.p.subjects.splice(i,1)
   estado.p.tasks=estado.p.tasks.filter(t=>t.s!==i)
   for(const t of estado.p.tasks)if(t.s>i)t.s--
   for(const x of estado.p.skips||[]){if(x.s===i)delete x.s;else if(x.s>i)x.s--}
   popup.close()
   save()
  }
 }
 const inputs=editor.querySelectorAll('input')
 inputs[3].max=1440
 function preview(){
 editor.querySelector('#examPreview').textContent=inputs[2].value&&+inputs[3].value?'Horario: '+examTime({end:inputs[1].value+'T'+inputs[2].value,duration:+inputs[3].value}):''
 }
 inputs[2].oninput=inputs[3].oninput=preview
 preview()
}
