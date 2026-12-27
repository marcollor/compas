// Escenarios inventados. No usar aquí planes, calendarios ni fechas reales.
const fecha=(i:number)=>new Date(Date.UTC(2030,3,1+i)).toISOString().slice(0,10)
const agendas:Record<string,number[][]>={
 regular:[[540,720]],
 partido:[[480,540],[780,840],[1200,1260]],
 migas:[[480,510],[600,630],[720,750],[900,930],[1080,1110],[1260,1290]],
 turnos:[[420,600],[1020,1200]],
 variable:[[540,600],[840,960],[1080,1260]]
}
// Nombre, agenda, días hasta cada examen, horas por materia, ¿cabe todo?
const casos:[string,string,number[],number[],boolean][]=[
 ['Sprint','regular',[2],[4],true],
 ['Al minuto','regular',[1],[3],true],
 ['Falta media hora','regular',[1],[3.5],false],
 ['Cero huecos','vacio',[5],[1],false],
 ['Fragmentos bajo el mínimo','migas',[10],[2],false],
 ['Doblete','partido',[6,6],[5,6],true],
 ['Semana de parciales','regular',[8,9,10,11,12,13,14,15],[2,1,3,2,1,2,3,1],true],
 ['Dos finales largos','turnos',[28,55],[42,54],true],
 ['Cuatrimestre','variable',[10,40,90],[6,25,48],true],
 ['Embudo inicial','regular',[1,30],[7,2],false],
 ['Maratón','partido',[4,5,6,7],[12,10,8,7],false],
 ['Guardias','variable',[7,8,20],[2,8,14],true],
 ['Sin temario','regular',[4],[0],true]
]
export const escenarios=casos.map(([nombre,modo,dias,horas,cabe])=>{
 const p:any={name:nombre,start:fecha(0),min:60,activityMin:15,goal:45,max:2,log:[],extra:[],slots:[],subjects:[],tasks:[]}
 for(let i=0;i<Math.max(...dias);i++){
  const ventanas=agendas[modo]||[]
  if(modo==='variable'&&i%4===0)continue
  const elegidas=['turnos','variable'].includes(modo)?[ventanas[i%ventanas.length]]:ventanas
  for(const [a,b] of elegidas)p.slots.push([fecha(i),a,b])
 }
 dias.forEach((d,s)=>{
  p.subjects.push({name:'Materia '+(s+1),end:fecha(d)+(s%2?'T16:00':'T09:00'),duration:120})
  for(let m=horas[s]*60;m>0;m-=60)p.tasks.push({id:p.tasks.length,s,topic:'Unidad '+(p.tasks.length+1),type:1,m:Math.min(m,60),gap:0,credit:0,creditDate:null})
 })
 return {nombre,plan:p,cabe}
})

// Planes aleatorios reproducibles con estudio, ejercicios y repasos.
export function aleatorios(cuantos:number,semilla=321){
 const azar=(n:number)=>{semilla=semilla*16807%2147483647;return semilla%n}
 return Array.from({length:cuantos},()=>{
  const subjects=Array.from({length:1+azar(4)},(_,s)=>({name:'S'+s,end:fecha(4+azar(8))+'T'+String(8+azar(10)).padStart(2,'0')+':00',duration:30+azar(10)*15}))
  const slots=Array.from({length:12},(_,i)=>[fecha(i),480,480+15*(1+azar(20))])
  const trabajo:[number,number,string,number][]=[]
  for(let i=0;i<subjects.length;i++)for(let j=0;j<2;j++){
   trabajo.push([1,15*(1+azar(8)),'T'+j,i],[2,15*(1+azar(6)),'T'+j,i])
   for(let k=0;k<3;k++)trabajo.push([4,15,'T'+j,i])
  }
  return {start:fecha(0),subjects,slots,log:[],extra:[],min:[15,30,45,60][azar(4)],activityMin:15,goal:45,max:1+azar(3),intervals:[1,2,1],
   tasks:trabajo.map(([type,m,topic,s],id)=>({id,s,topic,type,m}))} as any
 })
}
