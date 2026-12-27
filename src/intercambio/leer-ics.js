import {distance,sum} from '../modelo/utiles'

// Read VEVENT properties only. Never fetch attachments, links or alarm actions.
export function readIcs(text,from,to){
 if(!from||!to||from>to||distance(from,to)>730)throw Error('Elige un periodo de hasta dos años.')
 const lines=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n[ \t]/g,'').split('\n')
 const records=[],events=[],issues=[],zones=new Map()
 let record,depth=0,cancel=false,steps=0
 for(const line of lines){
  if(/^METHOD:CANCEL$/i.test(line))cancel=true
  if(/^BEGIN:VEVENT$/i.test(line)){record=new Map();depth=0;continue}
  if(!record)continue
  if(/^END:VEVENT$/i.test(line)){records.push(record);record=null;continue}
  if(/^BEGIN:/i.test(line)){depth++;continue}
  if(/^END:/i.test(line)){depth--;continue}
  if(depth)continue
  const i=line.indexOf(':')
  if(i<1)continue
  const head=line.slice(0,i),key=head.split(';')[0].toUpperCase()
  if(!record.has(key))record.set(key,[])
  record.get(key).push({v:line.slice(i+1),zone:head.match(/;TZID="?([^";]+)/i)?.[1]})
 }
 if(!records.length||record||cancel)throw Error(cancel?'El archivo contiene cancelaciones.':'No se han encontrado eventos completos en el archivo.')
 const get=(r,k)=>r.get(k)?.[0]
 const val=(r,k)=>get(r,k)?.v||''
 const iso=ms=>new Date(ms).toISOString().slice(0,10)
 const localDate=t=>[t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-')
 const minute=t=>t.getHours()*60+t.getMinutes()
 const oneDay=86400000
 function parse(prop,fallback){
  const m=prop?.v.match(/^(\d{4})(\d\d)(\d\d)(?:T([01]\d|2[0-3])([0-5]\d)([0-5]\d)?(Z)?)?$/i)
  if(!m)throw Error('Fecha u hora no válida')
  const ms=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4]||0,+m[5]||0,+m[6]||0)
  if(iso(ms).replaceAll('-','')!==m[1]+m[2]+m[3])throw Error('Fecha no válida')
  return {ms,all:!m[4],zone:m[7]?'UTC':prop.zone||fallback}
 }
 // Wall-clock timestamps are expanded in the event zone, including DST changes.
 function instant({ms,zone,all}){
  if(zone==='UTC'&&!all)return ms
  if(!zone||all)return +new Date(new Date(ms).toISOString().slice(0,19))
  if(!zones.has(zone))zones.set(zone,new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}))
  let t=ms
  for(let n=0;n<3;n++){
   const x=Object.fromEntries(zones.get(zone).formatToParts(t).map(c=>[c.type,c.value]))
   const offset=ms-Date.UTC(+x.year,+x.month-1,+x.day,+x.hour,+x.minute,+x.second)
   if(!offset)return t
   t+=offset
  }
  throw Error('Hora inexistente en la zona del evento')
 }
 const omitted=new Map()
 for(const r of records){
  const id=get(r,'RECURRENCE-ID'),uid=val(r,'UID')
  if(!id||!uid)continue
  if(!omitted.has(uid))omitted.set(uid,[])
  omitted.get(uid).push(id)
 }
 for(const r of records){
  if(val(r,'STATUS').toUpperCase()==='CANCELLED')continue
  const title=val(r,'SUMMARY').replace(/\\([nN,;\\])/g,(_,s)=>/n/i.test(s)?' ':s)||'Sin título'
  const startIndex=events.length
  try{
   const start=parse(get(r,'DTSTART')),end=get(r,'DTEND')
   let duration
   if(end)duration=instant(parse(end,start.zone))-instant(start)
   else if(r.has('DURATION')){
    const parts=val(r,'DURATION').match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/)
    if(!parts)throw Error('Duración no válida')
    duration=parts.slice(1).reduce((a,v,i)=>a+(Number(v)||0)*[604800,86400,3600,60,1][i],0)*1000
   }else duration=start.all?oneDay:0
   if(start.all&&end)duration=parse(end).ms-start.ms
   if(!Number.isFinite(duration)||duration<=0)throw Error('Falta una duración positiva')
   const except=new Set()
   const dates=(r.get('EXDATE')||[]).concat(r.has('RECURRENCE-ID')?[]:omitted.get(val(r,'UID'))||[])
   for(const prop of dates)for(const v of prop.v.split(','))except.add(instant(parse({...prop,v},start.zone)))
   const seen=new Set()
   function add(item){
    const time=instant(item)
    if(except.has(time)||seen.has(time))return
    seen.add(time)
    const a=new Date(time),b=new Date(item.all?instant({...item,ms:item.ms+duration}):time+duration)
    const first=localDate(a),last=localDate(b)
    if(last<from||first>to)return
    const slots=[]
    for(let d=first<from?from:first;d<=last&&d<=to;d=iso(Date.parse(d)+oneDay)){
     if(++steps>150000)throw Error('Demasiadas fechas')
     const lo=d===first?minute(a):0,hi=d===last?minute(b):1440
     if(lo<hi)slots.push([d,lo,hi])
    }
    if(slots.length)events.push({title,slots,all:item.all})
   }
   const rule=val(r,'RRULE').toUpperCase()
   if(!rule)add(start)
   else{
    const options=Object.fromEntries(rule.split(';').map(x=>x.split('=')))
    const {FREQ,INTERVAL=1,COUNT=Infinity,UNTIL,BYDAY,WKST='MO'}=options
    const week=['MO','TU','WE','TH','FR','SA','SU']
    const weekdays=BYDAY?.split(',').map(d=>week.indexOf(d))
    if(!['DAILY','WEEKLY'].includes(FREQ)||Object.keys(options).some(k=>!['FREQ','INTERVAL','COUNT','UNTIL','BYDAY','WKST'].includes(k))||
       !week.includes(WKST)||weekdays?.includes(-1)||!(+INTERVAL>=1&&Number.isInteger(+INTERVAL))||!(COUNT===Infinity||+COUNT>=1&&Number.isInteger(+COUNT)))throw Error('Repetición no compatible')
    const limit=UNTIL?instant(parse({v:UNTIL},start.zone))+(UNTIL.length===8?oneDay-1:0):Infinity
    const wd=(new Date(start.ms).getUTCDay()+6)%7,offset=(wd-week.indexOf(WKST)+7)%7
    let count=0
    for(let n=0;count<COUNT&&start.ms+n*oneDay<Date.parse(to)+2*oneDay;n++){
     if(++steps>150000)throw Error('Demasiadas fechas')
     if(FREQ==='WEEKLY'?Math.floor((n+offset)/7)%INTERVAL:n%INTERVAL)continue
     if(weekdays?!weekdays.includes((wd+n)%7):FREQ==='WEEKLY'&&n%7)continue
     const item={...start,ms:start.ms+n*oneDay}
     if(instant(item)>limit)break
     count++
     add(item)
    }
   }
   for(const prop of r.get('RDATE')||[])for(const v of prop.v.split(','))add(parse({...prop,v},start.zone))
  }catch(error){
   if(steps>150000)throw Error('El calendario es demasiado grande. Acota el periodo o exporta menos eventos.')
   events.length=startIndex
   issues.push(title+' · '+(error instanceof RangeError?'Zona horaria o fecha no compatible':error.message))
  }
 }
 events.sort((a,b)=>a.slots[0][0].localeCompare(b.slots[0][0])||a.slots[0][1]-b.slots[0][1])
 return {events,issues}
}
export function icsChanges(existing,selected){
 const merged=[]
 for(const [d,a,b] of selected.flatMap(e=>e.slots).sort((x,y)=>x[0].localeCompare(y[0])||x[1]-y[1])){
  const last=merged.at(-1)
  if(last&&last[0]===d&&last[2]>=a)last[2]=Math.max(last[2],b)
  else merged.push([d,a,b])
 }
 const byDay=new Map()
 for(const cut of existing){
  if(!byDay.has(cut[0]))byDay.set(cut[0],[])
  byDay.get(cut[0]).push(cut)
 }
 const result=existing.slice()
 let minutes=0,first
 for(const slot of merged){
  const [d]=slot
  let parts=[slot]
  for(const [,lo,hi] of byDay.get(d)||[]){
   parts=parts.flatMap(x=>x[2]<=lo||x[1]>=hi?[x]:[[d,x[1],lo],[d,hi,x[2]]].filter(y=>y[1]<y[2]))
  }
  const delta=sum(parts.map(x=>x[2]-x[1]))
  if(delta){minutes+=delta;if(!first||d<first)first=d}
  result.push(...parts)
 }
 return {slots:result,minutes,first}
}
