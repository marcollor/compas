import {library,transact} from '../almacenamiento/biblioteca'
import {todayISO} from '../calendario/fechas'
import {estado} from '../estado'
import {planningStart} from '../pantallas/principal'

// Remember the minutes planned for each day, to compare them with real study.
// Today's goal is fixed once there is any activity.
export function keepForecast(){
 if(estado.wizard||!estado.activeId)return
 const today=todayISO(),next={}
 for(const [d,m] of Object.entries(estado.p.planned||{}))if(d<today)next[d]=m
 const add=(d,m)=>next[d]=(next[d]||0)+m
 const active=estado.p.log.some(l=>l.d===today)||(estado.p.skips||[]).some(x=>x.d===today)
 const goal=active?estado.p.planned?.[today]:undefined
 for(const b of estado.result.blocks)if(b.d>today||b.d===today&&goal===undefined)add(b.d,b.b-b.a)
 if(goal!==undefined)next[today]=goal
 else for(const l of estado.p.log)if(l.d===today)add(today,l.m)
 const sorted=Object.fromEntries(Object.entries(next).sort(([a],[b])=>a.localeCompare(b)))
 if(JSON.stringify(sorted)===JSON.stringify(estado.p.planned||{}))return
 estado.p.planned=sorted
 estado.plannedInput=planningStart()+JSON.stringify(estado.p)
 if(!estado.planHistory.current.rows)estado.planHistory.current.data=JSON.stringify(estado.p)
 const item=library.get(estado.activeId)
 if(!item||item.step!=null)return
 item.data=JSON.parse(JSON.stringify(estado.p))
 if(estado.database)transact('put',item).catch(()=>{})
 else try{localStorage.setItem('compas:'+item.id,JSON.stringify(item))}catch{}
}
