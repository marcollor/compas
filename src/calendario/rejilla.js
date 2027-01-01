import {entryLines,timeRuler} from './escala'
import {todayISO} from './fechas'
import {estado} from '../estado'
import {changing,mark} from '../pantallas/principal'
import {clock,day,esc,h,sum,weekday} from '../modelo/utiles'
import {examTime} from '../planificador/franjas'

export function scheduleGrid(start){
 const month=estado.calendarMode==='month'
 const days=Array.from({length:month?42:estado.calendarMode==="three"?3:7},(_,i)=>day(start,i))
 if(month)while(!days.at(-7).startsWith(estado.cursor.slice(0,7)))days.splice(-7)
 const entries=[...estado.result.events.map((b,i)=>({...b,i,logged:false})),...estado.result.loggedEvents.map((b,i)=>({...b,i,logged:true})),...estado.result.missedEvents.map((b,i)=>({...b,i,missed:true}))]
 .filter(x=>days.includes(x.d)).sort((a,b)=>a.a-b.a)
 const first=Math.max(0,Math.min(7,...entries.map(x=>Math.floor(x.a/60)-1)))
 const last=Math.min(24,Math.max(21,...entries.map(x=>Math.ceil(x.b/60)+1)))
 const names=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom']
 const list=d=>entries.filter(x=>x.d===d)
 const total=d=>h(sum(list(d).map(x=>x.b-x.a)))
 const number=d=>'<button class="'+(d===todayISO()?'today':'')+'" onclick="switchCalendar(&quot;'+(month?'week':'queue')+'&quot;,&quot;'+d+'&quot;)">'+Number(d.slice(8))+'</button>'
 const exams=d=>estado.p.subjects.filter(s=>s.end.startsWith(d)).map(s=>'<div class=exam>Examen '+esc(s.name)+' '+examTime(s)+'</div>').join('')
 function entry(x){
 const name=esc(estado.p.subjects[x.s].name)
 const activity=esc(x.activity)
 const topics=x.topics.map(esc).join(' · ')
 const time=clock(x.a)+' – '+clock(x.b)
 const tint=['#e7e8ff','#fff1df','#dff2e9','#fae6f1','#fff5cc'][x.s%5]
 const ink=['#6466ad','#bc7728','#247351','#aa4b84','#aa8518'][x.s%5]
 const lines=month?3:entryLines((x.b-x.a)/60,estado.calendarHeight)
 const initials=esc(estado.p.subjects[x.s].name.split(/\s+/).filter(w=>/^[A-ZÁÉÍÓÚÑ]/.test(w)).map(w=>w[0]).join(''))
 const caption=(month?clock(x.a)+' ':'<span class=initials '+(lines===1?'':'hidden')+'>'+initials+' · </span>')+activity
 const detail=(x.missed?'Sin marcar · ':'')+time+' · '+name+' · '+activity+' · '+topics
 return '<button class="entry '+(x.logged?'logged':x.missed?'missed':'')+'" title="'+detail+'" aria-label="'+detail+'" style="--ink:'+ink+';--tint:'+tint+';--begin:'+(x.a/60-first)+';--length:'+(x.b-x.a)/60+';--lines:'+lines+'" onclick="inspectEntry('+x.i+','+(x.missed?'&quot;missed&quot;':x.logged)+','+x.a+')"><span class=caption><b>'+(x.logged?'✓ ':'')+caption+'</b><span>'+name+'</span>'+(month?'':'<span class=entryTime '+(lines<4?'hidden':'')+'>'+time+'</span>')+topics+'</span></button>'
 }
 let html='<section class="planner schedule"><div class=agenda><div class=cal style="--hour:'+estado.calendarHeight+'px;grid-template-columns:'+(month?'':'55px ')+'repeat('+(month?7:days.length)+',minmax(0,1fr))">'
 if(month){
 html+=names.map(n=>'<div class=calhead>'+n+'</div>').join('')
 for(let d of days)html+='<div class="datecell '+(d.startsWith(estado.cursor.slice(0,7))?'':'off')+(changing(d)?' calcLane':'')+'"><div class=row'+mark(d)+'>'+number(d)+'<small>'+total(d)+'</small></div><div class=dayEntries>'+exams(d)+list(d).map(entry).join('')+'</div></div>'
 }else{
 html+='<div class=calhead>Hora</div>'+days.map((d,i)=>'<div class=calhead'+mark(d)+'>'+names[weekday(d)]+' '+number(d)+'<small>'+total(d)+'</small>'+exams(d)+'</div>').join('')
 html+=timeRuler(first,last)
 for(let d of days)html+='<div class="lane'+(changing(d)?' calcLane':'')+'" style="--hours:'+(last-first)+'">'+list(d).map(entry).join('')+'</div>'
 }
 return html+'</div></div></section>'
}
