import {btn} from './dialogo'
import {esc} from '../modelo/utiles'

export function notify(text,undo=false){
 clearTimeout(notify.timer)
 toast.innerHTML='<span>'+esc(text)+'</span>'+(undo?btn('Deshacer','restorePlan(false)'):'')
 toast.hidden=false
 notify.timer=setTimeout(()=>toast.hidden=true,8000)
}
