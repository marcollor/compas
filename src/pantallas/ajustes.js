import {save} from '../almacenamiento/biblioteca'
import {estado} from '../estado'
import {standardTypes} from '../modelo/plan'
import {esc,h} from '../modelo/utiles'
import {leaveBudget} from './presupuesto'
import {intervals,reviewLength,splitReviews} from '../planificador/repasos'

export function settings(){
 if(!leaveBudget())return
 const options=[
 ['Mínimo por asignatura','Tiempo seguido antes de cambiar de asignatura.',estado.p.min,5],
 ['Mínimo por actividad','Los repasos pueden ser más cortos.',estado.p.activityMin??15,5],
 ['Duración preferida','Al repartir un bloque entre tareas independientes, se intenta dar este tiempo a cada una. Si sobra tiempo se amplían. Las parejas usan sus propios minutos.',estado.p.goal,5],
 ['Máximo seguido por asignatura','Si un examen no encaja, se añaden 30 min a su asignatura. Después se prueba con la anterior y de nuevo con la actual. Los exámenes posteriores mantienen su límite.',estado.p.continuousMin??Math.max(90,estado.p.min),15],
 ['Máximo sin descanso','',estado.p.periodMin??180,15],
 ['Máximo de asignaturas','',estado.p.max,1],
 ['Duración del descanso','Se reserva una pausa dentro de las franjas largas. Después vuelve a empezar el recuento de asignaturas.',estado.p.breakMin??10,5]
 ]
 function cycleFields(c,first,second){
  return '<div class=cycleFields>'+['Activar al superar',first,second].map((label,i)=>{
   const key=['threshold','lead','follow'][i]
   return '<label>'+label+'<span><input type=number required min=1 max=1440 class="'+key+'" value="'+esc(c?.[key]??[60,60,30][i])+'"> min</span></label>'
  }).join('')+'</div>'
 }
 const readCycle=box=>Object.fromEntries(['threshold','lead','follow'].map(k=>[k,+box.querySelector('.'+k).value]))
 const line=([name,help,value,step],i)=>'<div class=settingLine><div><b>'+name+'</b><small>'+help+'</small></div><div class=stepper><button type=button aria-label="Reducir '+name+'">−</button><input type=number min=1 required aria-label="'+name+'" value="'+value+'">'+(i===5?'':'<small>min</small>')+'<button type=button aria-label="Aumentar '+name+'">＋</button></div></div>'
 editor.className='prefs'
 popup.setAttribute('aria-label','Configuración')
 editor.innerHTML='<div class=head><h2>Configuración</h2><button class=closePref type=button aria-label="Cerrar" onclick="popup.close()">×</button></div>'+
 '<div class=switches><button type=button>Sesiones</button><button type=button>Actividades</button><button type=button>Repasos</button></div>'+
 '<div class=panes><div class=pane><h3>Duración y límites de estudio</h3>'+options.slice(0,4).map(line).join('')+'<div class=periodSettings>'+line(options[4],4)+line(options[5],5)+'</div>'+line(options[6],6)+'<div class=hint id=previewSettings></div></div>'+
 '<div class="pane activities" hidden><h3>Teoría y ejercicios</h3><label class=ruleCheck><input type=checkbox id=alternate '+(estado.p.alternate!==false?'checked':'')+'> Alternar teoría y ejercicios</label>'+cycleFields(estado.p.cycle,'Teoría','Ejercicios')+'<small id=cycleHelp></small>'+
 '<div class=extraHeading><h3>Actividades adicionales</h3><button type=button id=addField>＋ Añadir</button></div><small>Cada actividad añade una columna al presupuesto y puede depender de una columna anterior del mismo tema.</small>'+
 '<div id=additional></div><div class=hint>Sesiones limita las asignaturas distintas entre descansos. Varias actividades de una misma materia cuentan una sola vez. Los repasos quedan fuera del límite.</div></div>'+
 '<div class=pane hidden><h3>Valores de repaso</h3><small>En Presupuesto puedes cambiar la cantidad por asignatura y los minutos por tema. El último repaso se acerca al examen.</small><label class=settingLine>Duración por repaso (min) <input id=reviewLength type=number min=1 max=1440 required value="'+reviewLength(estado.p)+'"></label><label class=settingLine>Número de repasos por defecto <input id=reviewCount type=number min=1 max=20 required value="'+intervals(estado.p).length+'"></label><small>El último repaso se reserva lo más cerca posible del examen. Los repasos con avance conservan su duración.</small><div id=gapList></div><div class=hint id=reviewExample></div></div></div>'+
 '<div class=problem role=alert></div><div class=actions><button type=button onclick="popup.close()">Cancelar</button><button class=on>Guardar cambios</button></div>'
 const panes=editor.querySelectorAll('.pane'),buttons=editor.querySelectorAll('.switches button')

 const countField=editor.querySelector('#reviewCount')
 const gapList=editor.querySelector('#gapList')
 const cacheDays=intervals(estado.p).slice()
 let reviewFields=[]
 function rebuildDays(){
  reviewFields.forEach((v,k)=>cacheDays[k]=v.value)
  if(!countField.validity.valid)return
  gapList.innerHTML=Array.from({length:Number(countField.value)-1},(_,i)=>{
   const name=i?'Repaso '+i+' → repaso '+(i+1):'Estudio → repaso 1'
   return '<label class=settingLine><b>'+name+'</b><span><input class=reviewDays type=number min=1 max=365 required value="'+esc(cacheDays[i]??Math.min(365,2**i))+'"> días</span></label>'
  }).join('')
  reviewFields=Array.from(gapList.querySelectorAll('input'))
 }
 countField.oninput=rebuildDays
 rebuildDays()
 const inputs=Array.from(editor.querySelectorAll('.stepper input'))
 const error=editor.querySelector('.problem')
 const extraBox=editor.querySelector('#additional')
 const alternate=editor.querySelector('#alternate')
 function explainCycles(){
  const box=editor.querySelector('.activities .cycleFields')
  box.hidden=!alternate.checked
  const c=readCycle(box)
  editor.querySelector('#cycleHelp').textContent=alternate.checked?'Si un tema supera '+c.threshold+' min de teoría, se alternan '+c.lead+' min de teoría y '+c.follow+' min de ejercicios. Se ajustan a las horas disponibles.':'Primero se completa la teoría del tema y después sus ejercicios.'
 }
 alternate.onchange=explainCycles
 explainCycles()
 function show(index){
  panes.forEach((pane,i)=>pane.hidden=i!==index)
  buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)))
  editor.querySelector('.panes').scrollTop=0
 }
 buttons.forEach((button,i)=>button.onclick=()=>show(i))
 function validate(){
  error.textContent=''
  const [min,activityMin,goal,continuousMin,periodMin,max,breakMin]=inputs.map(i=>Number(i.value))
  const invalid=inputs.find(i=>!i.validity.valid)
  if(invalid)error.textContent='Introduce números enteros mayores que cero.'
  else if(periodMin<min||periodMin>1440||breakMin>1440)error.textContent='El periodo sin descanso debe cubrir el mínimo por asignatura. El periodo y el descanso no pueden superar un día.'
  else if(continuousMin<min||continuousMin>1440)error.textContent='El máximo seguido debe cubrir el mínimo por asignatura y no superar 1440 min.'
  else if(activityMin>min)error.textContent='El mínimo por actividad supera el mínimo por asignatura.'
  else if(activityMin>goal)error.textContent='La duración preferida debe cubrir el mínimo por actividad.'
  editor.querySelector('#previewSettings').textContent=error.textContent?'Revisa los tiempos antes de guardar.':'Cada periodo de '+periodMin+' min admite hasta '+max+(max===1?' asignatura.':' asignaturas distintas.')+' Los repasos no cuentan y cambiar de actividad dentro de una asignatura no suma otra.'
  if(error.textContent)return [0,invalid||inputs[periodMin<min||periodMin>1440?4:breakMin>1440?6:continuousMin<min||continuousMin>1440?3:1]]
  if(!countField.validity.valid){error.textContent='Elige entre 1 y 20 repasos.';return [2,countField]}
  const durationField=editor.querySelector('#reviewLength')
  if(!durationField.validity.valid){error.textContent='Indica de 1 a 1440 minutos por repaso.';return [2,durationField]}
  const badGap=reviewFields.find(x=>!x.validity.valid)
  if(badGap){error.textContent='Cada intervalo debe ser un número entero de 1 a 365 días.';return [2,badGap]}
  let offset=0
  const offsets=reviewFields.map(x=>offset+=Number(x.value))
  editor.querySelector('#reviewExample').textContent=(offsets.length?'Días desde el estudio: '+offsets.join(', ')+'. ':'')+'Último repaso antes del examen. Total: '+h(+countField.value*Number(durationField.value))+'.'
  explainCycles()
  const pairedSources=new Set()
  if(alternate.checked)pairedSources.add(1)
  for(const row of extraBox.children){
   const column=row.querySelector('select').value==='column'
   const pair=row.querySelector('.pairExtra')
   row.querySelector('.dependency').hidden=!column
   row.querySelector('.cycleFields').hidden=!column||!pair.checked
   if(column&&pair.checked){
    const source=+row.querySelector('.source').value
    if(pairedSources.has(source)){
     error.textContent='Una actividad solo puede formar una pareja. Desactiva la otra alternancia o elige otra columna.'
     return [1,pair]
    }
    pairedSources.add(source)
    pairedSources.add(5+Array.from(extraBox.children).indexOf(row))
   }
  }
  for(const box of editor.querySelectorAll('.cycleFields:not([hidden])')){
   const bad=Array.from(box.querySelectorAll('input')).find(x=>!x.validity.valid||(!x.classList.contains('threshold')&&+x.value<activityMin))
   if(bad){error.textContent='Usa minutos enteros de 1 a 1440. Cada tramo debe cubrir el mínimo por actividad ('+activityMin+' min).';return [1,bad]}
  }
  const names=new Set([...standardTypes,'Teoría'].map(x=>x.toLocaleLowerCase('es')))
  for(const input of extraBox.querySelectorAll('.activityName')){
   const name=input.value.trim().toLocaleLowerCase('es')
   if(!name||names.has(name)){
    error.textContent=name?'Este nombre ya existe. Elige otro para la actividad.':'Escribe el nombre del campo o elimínalo.'
    return [1,input]
   }
   names.add(name)
  }
 }
 inputs.forEach((input,i)=>{
  input.parentElement.querySelectorAll('button').forEach((button,k)=>button.onclick=()=>{
   input.value=Math.max(1,Number(input.value)+(k?1:-1)*options[i][3])
   validate()
  })
 })
 function updateSources(){
  const columns=['Teoría','Ejercicios']
  for(const row of extraBox.children){
   const select=row.querySelector('.source')
   const saved=select.selectedOptions[0]?.dataset.key??select.dataset.initial
   select.replaceChildren()
   columns.forEach((v,i)=>{
    const option=new Option(v,i<2?i+1:i+3)
    option.dataset.key=i<2?String(i+1):extraBox.children[i-2].dataset.key
    select.add(option)
    if(option.dataset.key===saved)option.selected=true
   })
   columns.push(row.querySelector('.activityName').value.trim()||'Columna '+(columns.length-1))
  }
 }
 let serial=0
 function append(name='',index=-1){
  const row=document.createElement('div')
  row.className='customRow'
  const used=index>=0&&estado.p.tasks.some(t=>t.type===index+5)
  const rule=estado.p.extraRules?.[index]
  row.innerHTML='<div class=activityHead><input class=activityName maxlength=50 aria-label="Nombre de actividad" placeholder="Ej. Simulacro" value="'+esc(name)+'">'+(used?'<small>En uso</small>':'<button type=button class=removeField aria-label="Eliminar campo">×</button>')+'</div>'+
   '<label>Programar <select aria-label="Cuándo programar"><option value=both>Después de teoría y ejercicios</option><option value=theory>Después de teoría</option><option value=free>Sin requisitos previos</option><option value=column>Vincular a otra columna</option></select></label>'+
   '<div class=dependency hidden><label>Actividad previa <select class=source></select></label><label class=ruleCheck><input class=pairExtra type=checkbox '+(rule?.cycle?'checked':'')+'> Alternar las dos actividades</label><small>Sin alternancia, primero se completa la actividad previa.</small></div>'+cycleFields(rule?.cycle,'Previa','Esta actividad')+
   '<label class=ruleCheck><input type=checkbox class=countLimit '+(rule?.count!==false?'checked':'')+'> Cuenta para el límite de asignaturas</label>'
  row.dataset.key=String(5+serial++)
  row.querySelector('.source').dataset.initial=String(rule?.source??1)
  row.querySelector('select').value=['theory','free','column'].includes(rule?.after)?rule.after:'both'
  row.dataset.original=index
  if(!used)row.querySelector('.removeField').onclick=()=>{
   if(Array.from(extraBox.children).some(r=>r.querySelector('select').value==='column'&&r.querySelector('.source').selectedOptions[0]?.dataset.key===row.dataset.key)){
    error.textContent='Cambia primero la dependencia que usa esta columna.'
    return
   }
   row.remove();updateSources();validate()
  }
  extraBox.append(row)
  updateSources()
  row.querySelector('.cycleFields').hidden=!rule?.cycle
  if(index<0)row.querySelector('.activityName').focus()
 }
 ;(estado.p.extra||[]).forEach(append)
 editor.querySelector('#addField').onclick=()=>append()
 editor.oninput=e=>{if(e.target.matches('.activityName'))updateSources();validate()}
 editor.onchange=validate
 editor.noValidate=true
 popup.onclose=()=>{
  editor.className=''
  editor.noValidate=false
  editor.oninput=null
  editor.onchange=null
  popup.removeAttribute('aria-label')
  popup.onclose=null
 }
 editor.onsubmit=e=>{
  e.preventDefault()
  const problem=validate()
  if(problem){show(problem[0]);problem[1].focus();return}
  const [min,activityMin,goal,continuousMin,periodMin,max,breakMin]=inputs.map(i=>Number(i.value))
  const rows=Array.from(extraBox.children)
  const extra=rows.map(r=>r.querySelector('.activityName').value.trim())
  estado.p.extraRules=rows.map(r=>{
   const after=r.querySelector('select').value
   const rule={after,count:r.querySelector('.countLimit').checked}
   if(after==='column'){
    rule.source=Number(r.querySelector('.source').value)
    if(r.querySelector('.pairExtra').checked)rule.cycle=readCycle(r)
   }
   return rule
  })
  estado.p.cycle=readCycle(editor.querySelector('.activities .cycleFields'))
  estado.p.alternate=alternate.checked
  const moved=type=>5+rows.findIndex(r=>Number(r.dataset.original)===type-5)
  for(const task of estado.p.tasks){
   if(task.type>=5)task.type=moved(task.type)
  }
  for(const s of estado.p.subjects){
   // moved() returns 4 for a removed column.
   if(s.first)s.first=s.first.map(t=>t>=5?moved(t):t).filter(t=>t!==4)
  }
  Object.assign(estado.p,{min,activityMin,goal,continuousMin,periodMin,max,breakMin,extra,reviewMinutes:+editor.querySelector("#reviewLength").value,intervals:[...reviewFields.map(x=>Number(x.value)),1]})
  splitReviews(estado.p)
  popup.close()
  save()
 }
 show(0)
 validate()
 popup.showModal()
 buttons[0].focus()
}
