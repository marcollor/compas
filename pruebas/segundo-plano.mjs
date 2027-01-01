// Comprueba que el plan se calcula en otro hilo, esperando a que no haya más
// cambios, y que las sesiones de hoy no se mueven al cambiar otra cosa.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
const raiz=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const dist=path.join(raiz,'dist/index.html')
const servidor=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(fs.readFileSync(dist))})
await new Promise(r=>servidor.listen(0,'127.0.0.1',r))
const browser=await chromium.launch(process.env.CHROME_CHANNEL==='bundled'?{}:{channel:process.env.CHROME_CHANNEL||'chrome'})
try{
 for(const url of [pathToFileURL(dist).href,'http://localhost:'+servidor.address().port+'/']){
  const context=await browser.newContext({locale:'es-ES',timezoneId:'Europe/Madrid'})
  const page=await context.newPage(),errores=[]
  let hilos=0
  page.on('worker',()=>hilos++)
  page.on('pageerror',e=>errores.push(e.message))
  page.on('dialog',d=>d.accept())
  await page.clock.setFixedTime(new Date('2030-04-02T09:00:00+02:00'))
  await page.goto(url)
  const listo=()=>page.waitForFunction(()=>!document.querySelector('#workspace.recalc'),null,{timeout:60000})
  await page.locator('#upload').setInputFiles(path.join(raiz,'pruebas/datos/plan-ejemplo.json'))
  await page.locator('#workspace').waitFor();await page.locator('#loading').waitFor({state:'hidden'});await listo()
  assert.ok(hilos>0,'no se ha usado otro hilo')
  const plan=()=>page.evaluate(()=>new Promise(r=>{const q=indexedDB.open('CompasEstudio');q.onsuccess=()=>{const g=q.result.transaction('plans').objectStore('plans').getAll();g.onsuccess=()=>r(g.result[0].data)}}))
  const antes=await plan()
  assert.ok(antes.hoy?.blocks.length,'hoy no ha quedado fijado')
  const hoy=()=>page.locator('#view .session h3').allInnerTexts()
  await page.locator('#tabs [data-tab="4"]').click()
  const sesiones=await hoy()
  // Varios cambios seguidos: no se calcula hasta que paran.
  const previos=hilos
  await page.locator('#tabs [data-tab="3"]').click()
  for(let i=0;i<3;i++){
   await page.evaluate(i=>{window.slot(undefined,'2030-04-0'+(5+i),1200);document.querySelector('#editor button.on').click()},i)
   await page.waitForTimeout(400)
  }
  assert.equal(await page.locator('#workspace.recalc').count(),1,'sin indicador de carga')
  assert.ok(await page.locator('[data-calc]').count()>1,'sin símbolos en los datos')
  assert.equal(hilos,previos,'ha calculado antes de que pararan los cambios')
  // La página responde mientras calcula.
  await page.waitForTimeout(1900)
  const inicio=Date.now();await page.locator('#tabs [data-tab="4"]').click();assert.ok(Date.now()-inicio<1500,'la página se ha quedado colgada')
  await listo()
  assert.equal(hilos,previos+1,'debía calcular una sola vez')
  assert.equal(await page.locator('[data-calc]').count(),0)
  assert.deepEqual(await hoy(),sesiones,'las sesiones de hoy se han movido')
  assert.deepEqual((await plan()).hoy,antes.hoy)
  // Al registrar la primera sesión, el resto de hoy sigue igual.
  await page.locator('#view button',{hasText:'Hecha'}).first().click();await listo()
  assert.equal((await hoy()).length,sesiones.length)
  // Pasa el día con la app abierta: lo que no se marcó sigue en su día.
  const previsto=(await plan()).previsto['2030-04-02']
  assert.ok(previsto?.length,'no se ha guardado lo previsto')
  await page.locator('#tabs [data-tab="3"]').click()
  await page.clock.setFixedTime(new Date('2030-04-03T00:05:00+02:00'))
  await page.evaluate(()=>window.switchCalendar('week','2030-04-02'));await listo()
  const sinMarcar=page.locator('#view .entry.missed')
  const quedan=await sinMarcar.count()
  assert.ok(quedan>0,'han desaparecido las sesiones de ayer')
  assert.deepEqual((await plan()).previsto['2030-04-02'],previsto,'se ha reescrito un día pasado')
  await page.evaluate(()=>window.switchCalendar('queue','2030-04-02'))
  await page.locator('#view .missedRow button',{hasText:'Hecha'}).first().click();await listo()
  assert.equal(await page.locator('#view .missedRow').count(),quedan-1)
  // En «Hoy», ayer se puede ver y corregir.
  await page.locator('#tabs [data-tab="4"]').click()
  await page.locator('#view .yesterdayToggle').click()
  const ayer=page.locator('#view .yesterdayToggle').locator('..')
  const hechas=()=>ayer.locator('.pill.ok').count()
  const antesHechas=await hechas()
  await ayer.locator('button',{hasText:'Hecha'}).first().click();await listo()
  assert.ok(await hechas()>=antesHechas&&await ayer.locator('.pill.late').count()===quedan-2,'no se ha marcado lo de ayer')
  await ayer.locator('button',{hasText:'Corregir'}).first().click()
  await page.locator('#popup[open] #editor .danger').click();await listo()
  assert.equal(await ayer.locator('.pill.late').count(),quedan-1,'no se ha podido corregir lo de ayer')
  assert.deepEqual(errores,[])
  console.log('Segundo plano OK:',url.split(':')[0])
  await context.close()
 }
}finally{await browser.close();servidor.close()}
