import {backupNotice} from '../almacenamiento/copias'
import {todayISO} from '../calendario/fechas'
import {estado} from '../estado'
import {todayKept} from '../planificador/hoy'
import {changing,mark,render} from './principal'
import {btn} from '../interfaz/dialogo'
import {clock,day,distance,esc,label,sum} from '../modelo/utiles'
import {readTimer,timerText} from '../seguimiento/cronometro'
import {longTime,nowMinutes} from '../seguimiento/tiempo'

export const subjectInk=s=>['#6466ad','#bc7728','#247351','#aa4b84','#aa8518'][s%5]
export function toggleYesterday(){
 estado.showYesterday=!estado.showYesterday
 render()
}
// Lo de ayer, para marcarlo o corregirlo sin buscarlo en el calendario.
function yesterdayView(d){
 if(d<estado.p.start)return ''
 const of=list=>estado.result[list].map((b,i)=>({...b,i,list})).filter(b=>b.d===d)
 const rows=[...of('missedEvents'),...of('loggedEvents'),...(estado.p.skips||[]).map((x,i)=>({...x,i,list:'skips'})).filter(x=>x.d===d)].sort((a,b)=>a.a-b.a)
 const missed=sum(of('missedEvents').map(b=>b.b-b.a)),open=estado.showYesterday
 let html='<div class=manualTool><button type=button class=yesterdayToggle aria-expanded="'+!!open+'" onclick="toggleYesterday()">'+(open?'Ocultar ayer':'Ver ayer'+(missed?' · '+longTime(missed)+' sin marcar':''))+'</button>'
 if(!open)return html+'</div>'
 html+='<h3>Ayer, '+label(d)+'</h3>'
 for(const x of rows){
  const time='<time>'+clock(x.a)+' – '+clock(x.b)+'<small>'+longTime(x.b-x.a)+'</small></time>'
  const name=x.s===undefined?'':esc(estado.p.subjects[x.s].name)
  const call=action=>action+'('+x.i+',&quot;'+x.list+'&quot;)'
  if(x.list==='skips')html+='<section class="session settled" style="--ink:#b9c6d8">'+time+'<div><span class=pill>'+(x.day?'Bloqueado':'Saltado')+'</span><p>'+name+'</p></div><div class=acts>'+btn('Recuperar hueco','unskip('+x.i+')')+'</div></section>'
  else if(x.list==='loggedEvents')html+='<section class="session settled" style="--ink:'+subjectInk(x.s)+'">'+time+'<div><span class="pill ok">✓ Hecha</span><h3>'+name+'</h3><p>'+x.topics.map(esc).join(' · ')+'</p></div><div class=acts>'+btn('Corregir','correctLog('+x.i+')')+'</div></section>'
  else html+='<section class=session style="--ink:'+subjectInk(x.s)+'">'+time+'<div><span class="pill late">Sin marcar</span><h3>'+name+'</h3><p>'+esc(x.activity)+' · '+x.topics.map(esc).join(' · ')+'</p></div><div class=acts>'+btn('✓ Hecha',call('quickDone'))+btn('A medias',call('finish'))+btn('Hice otra cosa',call('studyInstead'))+'</div></section>'
 }
 if(!rows.length)html+='<div class=guide>No hay nada apuntado ni previsto guardado de ayer.</div>'
 return html+'<div class=todayTools>'+btn('Añadir estudio de ayer','addStudy(&quot;'+d+'&quot;)')+'</div></div>'
}
export function todayView(){
 if(!estado.p.tasks.length)return '<div class=guide>Aún no hay temas que estudiar. '+(estado.p.subjects.length?btn('Ir al presupuesto','navigate(2)'):btn('Añadir un examen','navigate(0)'))+'</div>'
 const today=todayISO(),now=nowMinutes(),timer=readTimer(),mine=timer?.plan===estado.activeId?timer:null
 const pending=estado.result.events.map((b,i)=>({...b,i})).filter(b=>b.d===today)
 const logged=estado.result.loggedEvents.map((b,i)=>({...b,i,logged:true})).filter(b=>b.d===today)
 const skipped=(estado.p.skips||[]).map((x,i)=>({...x,i,skipped:true})).filter(x=>x.d===today)
 const done=sum(estado.p.log.filter(l=>l.d===today).map(l=>l.m)),goal=Math.max(estado.p.planned?.[today]||0,done)
 const next=estado.p.subjects.filter(s=>s.end>today+'T'+clock(now)).sort((a,b)=>a.end.localeCompare(b.end))[0]
 const days=next&&distance(today,next.end.slice(0,10))
 let html=''
 if(mine)html+='<section id=timer><div><b>'+esc(estado.p.subjects[mine.s]?.name||'')+'</b><p>'+esc((mine.topics||[]).join(' · '))+'</p></div><span id=timerClock role=timer>'+timerText(mine)+'</span>'+btn(mine.since?'Pausar':'Seguir','toggleTimer()')+'<button type=button class=on onclick="stopTimer()">Terminar</button>'+btn('Descartar','dropTimer()')+'</section>'
 html+='<section class=todayHead><h3>'+new Date(today+'T12:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,x=>x.toUpperCase())+'</h3><p>'+(next?'<b>'+esc(next.name)+'</b> · '+(days?days===1?'mañana':'en '+days+' días':'hoy')+' a las '+next.end.slice(11,16):'Sin exámenes pendientes')+'</p>'+
  '<progress aria-label="Avance de hoy" max="'+(goal||1)+'" value="'+done+'"></progress><p>'+(goal?longTime(done)+' de '+longTime(goal)+' de hoy':'Hoy no hay estudio previsto')+'</p>'+
  '<div class=todayTools>'+btn('Añadir estudio','addStudy()')+btn('Hoy no puedo','blockDays()')+(todayKept(estado.p,today)&&pending.some(b=>b.a>now)?'<button type=button class=manualTool onclick="reorganizeToday()">Reorganizar hoy</button>':'')+'</div></section>'
 const yesterday=day(today,-1)
 if(estado.p.planned?.[yesterday]&&!estado.p.log.some(l=>l.d===yesterday)&&!(estado.p.skips||[]).some(x=>x.d===yesterday&&x.day))html+='<section class=notice><span>Ayer había '+longTime(estado.p.planned[yesterday])+' previstas y no hay nada registrado. El plan ya las ha recolocado.</span>'+btn('Añadir lo que hice','addStudy(&quot;'+yesterday+'&quot;)')+'</section>'
 html+=yesterdayView(yesterday)
 const late=pending.filter(b=>b.b<=now)
 if(late.length)html+='<section class=notice><span>'+(late.length===1?'Una sesión ya ha pasado':late.length+' sesiones ya han pasado')+' sin registrar. Si no la hiciste, recoloca el trabajo desde ahora.</span>'.replace('la hiciste',late.length===1?'la hiciste':'las hiciste')+btn('Recolocar desde ahora','replanNow()')+'</section>'
 const first=pending.find(b=>b.b>now)
 for(const x of [...pending,...logged,...skipped].sort((a,b)=>a.a-b.a||a.b-b.b)){
  const time='<time>'+clock(x.a)+' – '+clock(x.b)+'<small>'+longTime(x.b-x.a)+'</small></time>'
  if(x.skipped)html+='<section class="session settled" style="--ink:#b9c6d8">'+time+'<div><span class=pill>'+(x.day?'Bloqueado':'Saltado')+'</span>'+(x.s===undefined?'':'<p>'+esc(estado.p.subjects[x.s].name)+'</p>')+'</div><div class=acts>'+btn('Recuperar hueco','unskip('+x.i+')')+'</div></section>'
  else if(x.logged)html+='<section class="session settled" style="--ink:'+subjectInk(x.s)+'">'+time+'<div><span class="pill ok">✓ Hecha</span><h3>'+esc(estado.p.subjects[x.s].name)+'</h3><p>'+x.topics.map(esc).join(' · ')+'</p></div><div class=acts>'+btn('Corregir','correctLog('+x.i+')')+'</div></section>'
  else{
   const running=mine&&mine.d===x.d&&mine.s===x.s&&mine.a===x.a
   const state=running?'<span class="pill now">En marcha</span>':x.b<=now?'<span class="pill late">Sin registrar</span>':x.a<=now?'<span class="pill now">Ahora</span>':x===first?'<span class=pill>Siguiente</span>':''
   html+='<section class="session '+(x===first?'current':'')+'" style="--ink:'+subjectInk(x.s)+'">'+time+'<div>'+state+'<h3'+mark(today)+'>'+esc(estado.p.subjects[x.s].name)+'</h3><p>'+esc(x.activity)+' · '+x.topics.map(esc).join(' · ')+'</p></div><div class=acts>'+
    (x.a<=now?'<button type=button class=manualTool onclick="studyInstead('+x.i+')">Hice otra cosa</button>':'')+(running?'':'<button type=button class="'+(x===first?'on':'')+'" onclick="quickDone('+x.i+')">✓ Hecha</button>'+btn('A medias','finish('+x.i+')')+btn('Saltar','skipBlock('+x.i+')')+(mine?'':btn('▶ Cronómetro','startTimer('+x.i+')')))+'</div></section>'
  }
 }
 if(!pending.length&&!(estado.result.empty&&changing(today))){
  const soon=estado.result.events.find(b=>b.d>today)
  html+='<div class=guide'+(estado.result.stale?' data-calc':'')+'>'+(logged.length?'Has terminado lo de hoy. ':'')+(soon?'Próxima sesión: '+label(soon.d)+' a las '+clock(soon.a)+' · '+esc(estado.p.subjects[soon.s].name)+'.':'No quedan sesiones programadas.')+'</div>'
 }
 return html+backupNotice()
}
