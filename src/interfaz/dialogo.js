import {save} from '../almacenamiento/biblioteca'
import {esc} from '../modelo/utiles'

export const btn=(name,action)=>'<button type=button '+(name==='×'?'aria-label="Eliminar tema" title="Eliminar tema" ':name==='‹'?'aria-label="Periodo anterior" ':name==='›'?'aria-label="Periodo siguiente" ':'')+'onclick="'+action+'">'+name+'</button>'
export const num=(n,min=1)=>'<input required type=number min='+min+' value='+n+'>'
export const field=(name,v,type='text')=>'<label>'+name+' <input required type='+type+' value="'+esc(v)+'"></label>'
export function form(name,body,commit){
 editor.innerHTML='<h2>'+esc(name)+'</h2>'+body+'<div class=formActions>'+btn('Cancelar','popup.close()')+' <button class=on>Guardar</button></div>'
 editor.onsubmit=e=>{
 e.preventDefault()
 let values=Array.from(editor.querySelectorAll('input,select'),x=>x.value)
 if(commit(values)===false)return
 popup.close();save()
 }
 popup.showModal()
}
