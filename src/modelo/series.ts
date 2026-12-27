import {clock,day,distance,weekday} from './utiles'

export function occurrences(start,rule){
 if(!rule)return [start]
 if(!rule.days.length)throw Error('Selecciona al menos un día de la semana.')
 const count=rule.mode==='count'
 const limit=rule.mode==='until'?distance(start,rule.value):count?Number(rule.value)*7:Number(rule.value)-1
 if(!Number.isInteger(limit)||limit<0||limit>7000)throw Error('Revisa el límite de repetición.')
 const dates=[]
 for(let n=0;n<=limit;n++){
  let d=day(start,n)
  if(rule.days.includes(weekday(d)))dates.push(d)
  if(count&&dates.length===Number(rule.value))break
 }
 if(!dates.length)throw Error('No hay días seleccionados dentro del intervalo.')
 return dates
}
export function changeSeries(slots,index,value,scope,rule,changed){
 const old=slots[index]
 const group=old?.[3]
 const selected=slots.filter((x,k)=>k===index||group&&x[3]===group&&scope!=='one'&&(scope==='all'||x[0]>=old[0]))
 const keep=slots.filter(x=>!selected.includes(x))
 if(!value)return keep
 const [d,a,b]=value
 if(a>=b)throw Error('La hora de fin debe ser posterior al inicio.')
 const delta=old?distance(old[0],d):0
 const start=selected.length?day(selected.map(x=>x[0]).sort()[0],delta):d
 const dates=changed?occurrences(start,rule):selected.length?selected.map(x=>day(x[0],delta)):[d]
 const id=dates.length>1?Math.max(0,...slots.map(x=>Number(x[3])||0))+1:null
 let nextRule=changed?rule:old?.[4]
 if(!changed&&nextRule&&delta){
  nextRule={...nextRule,days:nextRule.days.map(n=>(n+delta%7+7)%7)}
  if(nextRule.mode==='until')nextRule.value=day(nextRule.value,delta)
 }
 for(const date of dates){
  const entry:any=id?[date,a,b,id,nextRule]:[date,a,b]
  if(overlaps(keep,-1,entry))throw Error('Hay un solapamiento el '+date+' entre las '+clock(a)+' y las '+clock(b)+'. No se ha modificado la serie.')
  keep.push(entry)
 }
 return keep
}
export function overlaps(slots,index,[d,a,b]){
 return slots.some(([date,start,end],i)=>i!==index&&date===d&&a<end&&b>start)
}
