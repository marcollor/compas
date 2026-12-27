// Sirve dist/ en local y comprueba que se puede instalar y abrir sin conexión.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const dist=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist')
const tipos={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}
const servidor=http.createServer((req,res)=>{
 const nombre=new URL(req.url,'http://x').pathname.replace(/^\/compas\//,'')||'index.html'
 const archivo=path.join(dist,nombre)
 if(!archivo.startsWith(dist)||!fs.existsSync(archivo)){res.writeHead(404).end();return}
 res.writeHead(200,{'Content-Type':tipos[path.extname(archivo)]||'application/octet-stream'})
 res.end(fs.readFileSync(archivo))
})
await new Promise(r=>servidor.listen(0,'127.0.0.1',r))
const url='http://localhost:'+servidor.address().port+'/compas/'
const browser=await chromium.launch(process.env.CHROME_CHANNEL==='bundled'?{}:{channel:process.env.CHROME_CHANNEL||'chrome'})
try{
 const context=await browser.newContext(),page=await context.newPage(),errores=[]
 page.on('pageerror',e=>errores.push(e.message))
 await page.goto(url)
 await page.evaluate(()=>navigator.serviceWorker.ready)
 await page.reload()
 const cdp=await context.newCDPSession(page)
 const manifiesto=await cdp.send('Page.getAppManifest')
 assert.ok(manifiesto.url.endsWith('manifest.webmanifest'),'sin manifiesto')
 assert.deepEqual(manifiesto.errors,[])
 const {installabilityErrors}=await cdp.send('Page.getInstallabilityErrors')
 assert.deepEqual(installabilityErrors.filter(e=>e.errorId!=='in-incognito'),[])
 await context.setOffline(true)
 await new Promise(r=>servidor.close(r));servidor.closeAllConnections()
 await page.reload()
 await page.locator('.hero button').waitFor()
 await page.locator('.hero button').click()
 assert.deepEqual(errores,[])
 console.log('PWA OK: instalable y funciona sin conexión')
}finally{await browser.close();servidor.close()}
