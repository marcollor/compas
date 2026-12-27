import {blankPlan,migrate} from '../modelo/plan'

export function readStoredPlan(key){
 const data=JSON.parse(localStorage.getItem(key))
 if(!data)return null
 return data
}
export function load(){
 try{
  const saved=readStoredPlan('estudioV2')
  if(saved)return saved
  const legacy=readStoredPlan('estudioPlan')
  if(legacy)return migrate(legacy)
 }catch{}
 return blankPlan()
}
