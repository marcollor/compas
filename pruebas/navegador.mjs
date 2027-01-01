// Recorre la app original y la compilada con el mismo guion y compara lo que muestran.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
const raiz=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const datos=f=>path.join(raiz,'pruebas/datos',f)
// La versión de referencia replanifica hoy con cada cambio; se compara sin fijarlo.
const ejemplo={name:'plan-ejemplo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...JSON.parse(fs.readFileSync(datos('plan-ejemplo.json'))),fijarHoy:false}))}
const browser=await chromium.launch(process.env.CHROME_CHANNEL==='bundled'?{}:{channel:process.env.CHROME_CHANNEL||'chrome'})

async function recorrer(archivo,ancho,fecha){
 const context=await browser.newContext({viewport:{width:ancho,height:900},locale:'es-ES',timezoneId:'Europe/Madrid',acceptDownloads:true})
 const page=await context.newPage(),errores=[],pasos=[]
 await page.clock.setFixedTime(new Date(fecha))
 // identificadores deterministas para poder comparar
 await page.addInitScript(()=>{let n=0;crypto.randomUUID=()=>'00000000-0000-4000-8000-'+String(++n).padStart(12,'0')})
 // lo que la versión de un solo archivo no tiene queda fuera de la comparación
 await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>document.head.insertAdjacentHTML('beforeend','<style>[data-google],.subjectFirst,.manualTool{display:none!important}</style>')))
 page.on('pageerror',e=>errores.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errores.push(m.text())})
 page.on('dialog',d=>{pasos.push(['diálogo',d.message()]);d.accept()})
 page.setDefaultTimeout(8000)
 await page.goto(pathToFileURL(archivo).href)
 // la versión nueva calcula en segundo plano: se espera a que termine
 const calculado=()=>page.waitForFunction(()=>!document.querySelector('#workspace.recalc'),null,{timeout:60000})
 const foto=async nombre=>{await page.waitForTimeout(150);await calculado();pasos.push([nombre,await page.evaluate(()=>document.body.innerText.replace(/\d{1,2}:\d{2}:\d{2}/g,'hora'))])}
 const clic=s=>page.locator(s).first().click()
 const cerrar=()=>page.evaluate(()=>document.querySelector('#popup').close())
 const descargar=async(nombre,accion)=>{const [d]=await Promise.all([page.waitForEvent('download'),accion()]);pasos.push([nombre,fs.readFileSync(await d.path(),'utf8').replace(/DTSTAMP:\S+/g,'')])}
 const opcion=async texto=>{await clic('details.files summary');await page.locator('details.files button',{hasText:texto}).first().click()}
 const pestana=i=>page.locator('#tabs button').nth(i).click()
 await foto('inicio')
 await page.locator('#upload').setInputFiles(ejemplo)
 await page.locator('#workspace').waitFor();await page.locator('#loading').waitFor({state:'hidden'})
 await foto('importado')
 const n=await page.locator('#tabs button').count()
 for(let i=0;i<n;i++){await pestana(i);await foto('pestaña '+i)}
 await opcion('Configuración');await foto('configuración');await cerrar()
 await opcion('Editar plan');await foto('editar');await cerrar()
 await opcion('Importar huecos');await page.locator('#icsFile').setInputFiles(datos('disponibilidad.ics'));await foto('huecos ics');await cerrar()
 await opcion('No puedo estudiar');await foto('bloquear días');await cerrar()
 await opcion('Añadir estudio');// este diálogo cambió a propósito (hora final y actividades completadas): se compara su resultado
 await page.locator('#popup[open] #editor').waitFor();if(await page.locator('#popup[open] #editor button.on').count()){await page.locator('#editor button.on').click();await foto('estudio añadido');await cerrar()}
 await pestana(0);await foto('hoy tras registrar')
 for(const [texto,nombre] of [['Empezar','cronómetro'],['Pausar','pausa'],['Seguir','sigue'],['Terminar','terminado'],['Hecha','hecha rápida'],['Saltar','saltada']]){
  const b=page.locator('#view button',{hasText:texto}).first()
  if(await b.count()){await b.click();await foto(nombre);if(await page.locator('#popup[open]').count()){await page.locator('#editor button.on').click().catch(()=>{});await cerrar()}}
 }
 await page.keyboard.press('Control+z');await foto('deshacer')
 await page.keyboard.press('Control+y');await foto('rehacer')
 for(let i=0;i<n;i++){
  await pestana(i)
  for(const sel of ['[aria-label="Periodo siguiente"]','[aria-label="Periodo anterior"]','[title="Mes"]','[title="Semana"]']){
   const b=page.locator(sel).first();if(await b.isVisible()){await b.click();await foto(i+' '+sel)}
  }
 }
 await descargar('exportado json',()=>opcion('Exportar plan'))
 // previsto (lo de cada día) no existe en la versión de referencia
 const json=pasos.at(-1);json[1]=json[1].replace(/"previsto":\{.*?\}\]\}\]\},/,'')
 await opcion('Exportar calendario').catch(()=>{})
 if(await page.locator('#popup[open]').count()){await foto('diálogo ics');await descargar('exportado ics',()=>clic('#editor button.on'))}
 await page.reload();await page.locator('.planCard').first().waitFor();await foto('recargado')
 await clic('.planCard');await foto('reabierto')
 await opcion('Inicio y mis planes');await page.locator('#plans button',{hasText:'Borrar'}).first().click();await foto('borrado')
 await clic('.hero button');await foto('asistente')
 await page.screenshot({path:path.join(raiz,'pruebas/capturas',path.basename(archivo,'.html')+'-'+ancho+'.png')})
 await context.close()
 return {pasos,errores}
}
fs.mkdirSync(path.join(raiz,'pruebas/capturas'),{recursive:true})
let total=0
for(const [ancho,fecha] of [[1280,'2030-04-02T13:00:00+02:00'],[390,'2030-04-04T17:30:00+02:00']]){
 const a=await recorrer(path.join(raiz,'referencia/version-nueva.html'),ancho,fecha)
 const b=await recorrer(path.join(raiz,'dist/index.html'),ancho,fecha)
 assert.deepEqual(b.errores,a.errores,'errores distintos: '+JSON.stringify(b.errores))
 assert.equal(b.pasos.length,a.pasos.length)
 a.pasos.forEach(([nombre,texto],i)=>assert.equal(b.pasos[i][1],texto,ancho+'px: difiere en «'+nombre+'»'))
 total+=a.pasos.length
 console.log(ancho+'px:',a.pasos.length,'pasos iguales;',a.errores.length,'errores en ambas')
}
await browser.close()
console.log('Navegador OK,',total,'comprobaciones')
