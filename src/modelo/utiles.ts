export const sum=a=>a.reduce((s,n)=>s+n,0)
export const h=m=>+(m/60).toFixed(2)+' h'
export const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
// El planificador pide las mismas fechas miles de veces.
const days=new Map<string,string>()
export const day=(start,i)=>{
 const key=start+'|'+i
 let value=days.get(key)
 if(value===undefined){
  const t=Date.parse(start+'T00:00:00Z')+Number(i)*86400000
  value=Number.isFinite(t)?new Date(t).toISOString().slice(0,10):'Invalid Date'
  if(days.size>20000)days.clear()
  days.set(key,value)
 }
 return value
}
export const label=d=>new Date(d+'T12:00').toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short'})
export const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
export const mins=s=>+s.slice(0,2)*60 + +s.slice(3,5)
export const weekday=d=>(new Date(d+'T12:00').getDay()+6)%7
export const distance=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
