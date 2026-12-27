// Solo cuando la app se sirve por web. Al abrir el archivo en el PC no hace nada.
export function registrarPwa(){
 if(!/^https?:$/.test(location.protocol))return
 const enlace=document.createElement('link')
 enlace.rel='manifest'
 enlace.href='manifest.webmanifest'
 document.head.append(enlace)
 if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})
}
