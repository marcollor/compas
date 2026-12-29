import {timeRuler} from '../calendario/escala'
import {monday,spanButton,todayISO} from '../calendario/fechas'
import {estado} from '../estado'
import {icsChanges,readIcs} from './leer-ics'
import {btn,form} from '../interfaz/dialogo'
import {clock,day,esc,h,label,sum,weekday} from '../modelo/utiles'
import {leaveBudget} from '../pantallas/presupuesto'
import {mark,planningStart} from '../pantallas/principal'
import {studyPeriods} from '../planificador/auditoria'
import {examTime,free} from '../planificador/franjas'

export function importAvailability(){
 if(!leaveBudget())return
 const ignored=new Set()
 let text='',events=[],shown=[],changes,limit=40,request=0
 const last=[...estado.p.subjects.map(s=>s.end.slice(0,10)),estado.p.start].sort().at(-1)
 const until=last>estado.p.start?last:day(estado.p.start,90)
 form('Importar huecos de estudio',`<div class=icsImport>
 <p>Cada evento es un hueco de estudio. Se conservan tus franjas sin duplicar horas.</p>
 <div class=icsFileRow><button type=button id=icsChoose>Elegir archivo .ics</button><small id=icsFilename>Sin archivo</small><input hidden id=icsFile type=file accept=".ics,text/calendar" aria-label="Calendario .ics"></div>
 <div class=icsDates><label>Desde<input id=icsStart type=date required value="${estado.p.start}"></label>
 <label>Hasta<input id=icsEnd type=date required value="${until}"></label></div>
 <small>Fechas incluidas · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}.</small>
 <div id=icsNotice role=status></div>
 <div id=icsOptions hidden>
 <label>Filtrar por título<input id=icsSearch type=search placeholder="Todos los eventos"></label>
 <label id=icsAllDayRow hidden><input id=icsAllDay type=checkbox>Incluir eventos de día completo</label>
 <div class=row><b id=icsCount></b><button type=button id=icsToggle></button></div>
 <div class=guide id=icsSummary aria-live=polite></div>
 <div id=icsList></div>
 </div></div>`,()=>{
  if(!changes?.minutes)return false
  estado.p.slots=changes.slots
  estado.cursor=estado.focusDay=changes.first
  estado.tab=1
 })
 const el=id=>editor.querySelector('#ics'+id)
 const submit=editor.querySelector('.formActions .on')
 submit.textContent='Añadir huecos'
 submit.disabled=true
 function summary(){
  const selected=shown.filter(e=>!ignored.has(e))
  changes=icsChanges(estado.p.slots,selected)
  submit.disabled=!changes.minutes
  el('Count').textContent=selected.length+' de '+shown.length+' seleccionados'
  el('Toggle').textContent=selected.length===shown.length?'Desmarcar todos':'Seleccionar todos'
  el('Toggle').hidden=!shown.length
  const m=changes.minutes
  el('Summary').textContent=m?'Se añadirán '+(m>=60?Math.floor(m/60)+' h ':'')+(m%60?m%60+' min ':'')+'de disponibilidad antes de descontar pausas y exámenes.':
   !shown.length?'No hay eventos con estos filtros.':!selected.length?'Selecciona los huecos que quieres añadir.':'Todos los huecos seleccionados ya están disponibles.'
 }
 function display(){
  const query=el('Search').value.trim().toLocaleLowerCase('es')
  shown=events.filter(e=>(!e.all||el('AllDay').checked)&&e.title.toLocaleLowerCase('es').includes(query))
  const list=el('List')
  list.innerHTML=shown.slice(0,limit).map((e,i)=>{
   const [d,a]=e.slots[0],last=e.slots.at(-1)
   const range=label(d)+' · '+clock(a)+' – '+(last[0]!==d?label(last[0])+' · ':'')+clock(last[2])
   return '<label><input type=checkbox data-i="'+i+'" '+(ignored.has(e)?'':'checked')+'><span>'+esc(e.title)+'<small>'+esc(range)+'</small></span></label>'
  }).join('')+(shown.length>limit?'<button type=button id=icsMore>Mostrar más</button>':'')
  if(el('More'))el('More').onclick=()=>{limit+=40;display()}
  summary()
 }
 function clear(){
  changes=null;submit.disabled=true
  el('Options').hidden=true
  el('Notice').textContent=''
 }
 function preview(){
  clear()
  if(!text)return
  try{
   const {events:items,issues}=readIcs(text,el('Start').value,el('End').value)
   events=items
   ignored.clear();limit=40
   el('Notice').innerHTML=(!items.length?'<p>No hay huecos en estas fechas. Revisa el intervalo.</p>':'')+
    (issues.length?'<details class=warn><summary>Eventos omitidos ('+issues.length+')</summary>'+issues.slice(0,10).map(esc).join('<br>')+'</details>':'')
   el('Options').hidden=!items.length
   el('AllDayRow').hidden=!items.some(e=>e.all)
   display()
  }catch(error){el('Notice').textContent=error.message}
 }
 const file=el('File')
 el('Choose').onclick=()=>file.click()
 file.onchange=async()=>{
  clear();text=''
  const id=++request,f=file.files[0]
  el('Filename').textContent=f?.name||'Sin archivo'
  if(!f)return
  if(f.size>10000000){el('Notice').textContent='El archivo supera 10 MB. Exporta un calendario más pequeño.';return}
  try{
   const data=await f.text()
   if(id!==request||file!==el('File'))return
   if(!data.trim()){el('Notice').textContent='El archivo está vacío.';return}
   text=data;el('Search').value='';el('AllDay').checked=false;preview()
  }catch{if(id===request&&file===el('File'))el('Notice').textContent='No se pudo leer el archivo.'}
 }
 el('Start').oninput=el('End').oninput=preview
 el('Search').oninput=el('AllDay').onchange=()=>{limit=40;display()}
 el('List').onchange=e=>{
  const item=shown[e.target.dataset.i]
  if(e.target.checked)ignored.delete(item);else ignored.add(item)
  summary()
 }
 el('Toggle').onclick=()=>{
  const select=shown.some(e=>ignored.has(e))
  for(const item of shown)if(select)ignored.delete(item);else ignored.add(item)
  display()
 }
}
export function availability(){
 const month=estado.focusDay.slice(0,7)
 const start=!estado.monthly&&estado.spanDays===3?estado.focusDay:monday(estado.monthly?month+'-01':estado.focusDay)
 const days=Array.from({length:estado.monthly?42:estado.spanDays},(_,i)=>day(start,i))
 if(estado.monthly)while(days.at(-7).slice(0,7)>month)days.splice(-7)
 const rows=estado.p.slots.map(([d,a,b],i)=>({d,a,b,i})).filter(x=>days.includes(x.d)).sort((x,y)=>x.a-y.a)
 const periods=free({...estado.p,start:planningStart(),slots:studyPeriods(estado.p).periods,log:[]})
 const total=list=>{
  const dates=new Set(list.map(x=>x.d))
  return h(sum(periods.filter(x=>dates.has(x.d)).map(x=>x.b-x.a)))
 }
 const monthName=new Date(estado.focusDay+'T12:00').toLocaleDateString('es-ES',{month:'long',year:'numeric'})
 let range=estado.monthly?monthName:label(start)+' — '+label(days.at(-1))+' '+days.at(-1).slice(0,4)
 let html=(!estado.p.slots.length?'<p class=guide>Toca una hora para añadir una franja. También puedes arrastrar el ratón para marcar un intervalo.</p>':'')+'<section class="planner availability"><div class="avStatus"><b>'+total(rows.filter(x=>!estado.monthly||x.d.startsWith(month)))+' disponibles sin pausas ni exámenes</b>'
 if(!estado.monthly)html+='<button id=scaleText title="Restablecer escala al 100 %" onclick="resetScale()">'+Math.round(estado.hourHeight/60*100)+' %</button>'
 html+='</div>'
 html+='<div class=period>'+btn('‹','shiftDate(-1)')+'<h3>'+range+'</h3>'+btn('›','shiftDate(1)')+btn('Hoy','focusDay=todayISO();render()')+'</div>'
 html+='<div class=calendarActions><div class=viewPicker>'+spanButton(3,'3 días')+spanButton(7,'Semana')+spanButton(0,'Mes')+'</div><button onclick="importAvailability()">Importar .ics</button><button class=on onclick="slot(undefined,focusDay)">＋ Franja</button></div>'
 html+='<div class=clockWrap><div class=agenda><div class=cal style="--hour:'+estado.hourHeight+'px;grid-template-columns:'+(estado.monthly?'':'55px ')+'repeat('+(estado.monthly?7:estado.spanDays)+',1fr)">'
 let names=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom']
 const exams=d=>estado.p.subjects.filter(s=>s.end.startsWith(d)).map(s=>'<div class=exam>Examen '+esc(s.name)+' '+examTime(s)+'</div>').join('')
 const number=d=>'<button class="'+(d===todayISO()?'today':'')+'" onclick="event.stopPropagation();focusDay=this.dataset.date;monthly=false;render()" data-date="'+d+'">'+Number(d.slice(8))+'</button>'
 const eventButton=(x,style)=>{
  const items=[...estado.result.events,...estado.result.loggedEvents].filter(b=>b.d===x.d&&b.a<x.b&&b.b>x.a).sort((a,b)=>a.a-b.a)
  const lines=items.map(b=>clock(b.a)+' – '+clock(b.b)+' · '+estado.p.subjects[b.s].name+' · '+b.activity)
  const summary=items.map(b=>'<span class=slotGroup>'+esc(estado.p.subjects[b.s].name)+' · '+esc(b.activity)+'</span>').join('')
  return '<button class=event data-index="'+x.i+'" title="'+esc(lines.join('\n'))+'" style="'+style+'" onclick="event.stopPropagation();openSlot('+x.i+')">'+(estado.p.slots[x.i][3]?'↻ ':'')+clock(x.a)+' – '+clock(x.b)+summary+(estado.monthly?'':'<span class=grip title="Arrastra para cambiar la duración"></span>')+'</button>'
 }
 if(estado.monthly){
 html+=names.map(n=>'<div class=calhead>'+n+'</div>').join('')
 for(let d of days){
 let list=rows.filter(x=>x.d===d)
 html+='<div class="datecell '+(d===todayISO()?'marked':d.startsWith(month)?'':'off')+'" data-date="'+d+'" onclick="slot(undefined,this.dataset.date)"><div class=row>'+number(d)+'<small>'+total(list)+'</small></div>'+exams(d)+list.map(x=>eventButton(x,'')).join('')+'</div>'
 }
 }else{
 let first=Math.max(0,Math.min(7,...rows.map(x=>Math.floor(x.a/60)-1)))
 let last=24
 html+='<div class=calhead>Hora</div>'+days.map((d,i)=>'<div class="calhead '+(d===todayISO()?'marked':'')+'"'+mark(d)+'>'+names[weekday(d)]+' '+number(d)+'<small>'+total(rows.filter(x=>x.d===d))+'</small>'+exams(d)+'</div>').join('')
 html+=timeRuler(first,last)
 for(let d of days){
 html+='<div class=lane data-first="'+first*60+'" style="--hours:'+(last-first)+'" data-date="'+d+'" onclick="newTime(this.dataset.date,event,'+first*60+')">'+rows.filter(x=>x.d===d).map(x=>eventButton(x,'--begin:'+(x.a/60-first)+';--length:'+(x.b-x.a)/60)).join('')+'</div>'
 }
 }
 return html+'</div></div></div>'+'</section>'
}
