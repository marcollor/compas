// Primero la red, para recibir versiones nuevas; sin conexión, la copia guardada.
// No toca los planes: esos viven en IndexedDB y localStorage.
const CACHE='compas-v1'
const ARCHIVOS=['./','manifest.webmanifest','iconos/icono-192.png','iconos/icono-512.png']
self.addEventListener('install',e=>{
 e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ARCHIVOS)).then(()=>self.skipWaiting()))
})
self.addEventListener('activate',e=>{
 e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('compas-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
})
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return
 e.respondWith(fetch(e.request).then(r=>{
  if(r.ok){const copia=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,copia)))}
  return r
 }).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||Response.error())))
})
