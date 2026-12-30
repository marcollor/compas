// Recorre el diálogo con un Google simulado: crear, repetir, otro dispositivo y errores.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createServer} from 'vite'
const raiz=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
// El ID de cliente se sustituye por uno inventado solo para la prueba.
const servidor=await createServer({root:raiz,configFile:false,logLevel:'error',server:{port:0},plugins:[{name:'cliente-prueba',enforce:'pre',load(id){if(id.endsWith('/sincronizacion/config.ts'))return "export const ID_CLIENTE='prueba'"}}]})
await servidor.listen()
const url=servidor.resolvedUrls.local[0]
const browser=await chromium.launch(process.env.CHROME_CHANNEL==='bundled'?{}:{channel:process.env.CHROME_CHANNEL||'chrome'})

const google={calendario:null,eventos:new Map(),escrituras:0,limite:1,enCurso:0,maximo:0}
async function api(route){
 const req=route.request(),u=new URL(req.url()),ruta=u.pathname.replace('/calendar/v3/',''),metodo=req.method()
 const cuerpo=req.postData()?req.postDataJSON():null
 const responder=(json,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(json)})
 assert.equal(req.headers().authorization,'Bearer token')
 if(ruta==='users/me/calendarList')return responder({items:[{id:'prueba@example.com',primary:true,accessRole:'owner'},...(google.calendario?[{...google.calendario,accessRole:'owner'}]:[])]})
 if(metodo!=='GET')google.escrituras++
 if(ruta==='calendars'){google.calendario={id:'cal',...cuerpo};return responder(google.calendario)}
 if(ruta==='calendars/cal'){Object.assign(google.calendario,cuerpo);return responder(google.calendario)}
 if(metodo==='GET')return responder({items:[...google.eventos.values()]})
 if(metodo==='POST'){
  // cada escritura tarda un poco, para ver cuántas viajan a la vez
  google.maximo=Math.max(google.maximo,++google.enCurso)
  await new Promise(r=>setTimeout(r,100))
  google.enCurso--
  if(google.limite){google.limite--;return responder({error:{errors:[{reason:'rateLimitExceeded'}]}},403)}
  if(google.eventos.has(cuerpo.id))return responder({error:{message:'duplicate'}},409)
  google.eventos.set(cuerpo.id,cuerpo);return responder(cuerpo)
 }
 const id=ruta.split('/').at(-1)
 if(metodo==='PUT'){google.eventos.set(id,cuerpo);return responder(cuerpo)}
 google.eventos.get(id).status='cancelled'
 return route.fulfill({status:204,body:''})
}
async function dispositivo(userAgent){
 const context=await browser.newContext({locale:'es-ES',timezoneId:'Europe/Madrid',...(userAgent?{userAgent}:{})})
 const page=await context.newPage(),errores=[]
 page.on('pageerror',e=>errores.push(e.message))
 page.on('dialog',d=>d.accept())
 page.setDefaultTimeout(10000)
 await page.clock.setFixedTime(new Date('2030-04-02T13:00:00+02:00'))
 await page.route('https://accounts.google.com/gsi/client',r=>r.fulfill({contentType:'text/javascript',body:"window.google={accounts:{oauth2:{hasGrantedAllScopes:()=>true,initTokenClient:o=>({requestAccessToken:()=>setTimeout(()=>o.callback({access_token:'token'}))})}}}"}))
 await page.route('https://www.googleapis.com/**',api)
 await page.goto(url)
 await page.locator('#upload').setInputFiles(path.join(raiz,'pruebas/datos/plan-ejemplo.json'))
 await page.locator('#workspace').waitFor();await page.locator('#loading').waitFor({state:'hidden'})
 const sincronizar=async()=>{
  await page.evaluate(()=>{popup.close();syncGoogle()})
  await page.getByRole('button',{name:'Elegir cuenta y sincronizar'}).click()
 }
 const texto=s=>page.locator('#editor').getByText(s).first().waitFor()
 return {page,context,errores,sincronizar,texto}
}
try{
 const pc=await dispositivo()
 await pc.sincronizar()
 await pc.texto('Se creará el calendario');await pc.texto('prueba@example.com')
 assert.equal(google.escrituras,0,'no escribe antes de confirmar')
 await pc.page.getByRole('button',{name:'Crear calendario'}).click()
 await pc.texto('Listo:')
 const total=google.eventos.size
 assert.ok(total>0)
 // una actividad por evento, con aviso al empezar
 const sesiones=[...google.eventos.values()].filter(e=>e.extendedProperties.private.tipo==='sesion')
 assert.ok(sesiones.length&&sesiones.every(e=>e.summary.split(' · ').length===3&&!e.summary.includes(' + ')&&e.reminders.overrides[0].minutes===0))
 assert.ok(google.maximo>1&&google.maximo<=6,'en paralelo sin pasarse: '+google.maximo)
 // tras recargar, lo que no ha cambiado no se vuelve a escribir
 const escritas=google.escrituras
 await pc.page.reload();await pc.page.locator('.planCard').first().click();await pc.page.locator('#workspace').waitFor()
 await pc.sincronizar();await pc.texto('ya está al día')
 assert.equal(google.escrituras,escritas)
 await pc.sincronizar();await pc.texto('ya está al día')
 assert.equal(google.eventos.size,total)

 // lo estudiado se envía, sigue a sus correcciones y desaparece al borrarlo
 const hechos=()=>[...google.eventos.values()].filter(e=>e.extendedProperties.private.tipo==='hecho'&&e.status!=='cancelled')
 const antesHecho=hechos().length
 await pc.page.evaluate(async()=>{const {estado}=await import('/src/estado.js');const t=estado.p.tasks[0];estado.p.log.push({id:t.id,d:'2030-04-02',a:420,b:450,m:30,manual:true});render()})
 const actualizar=async()=>{await pc.sincronizar();await pc.texto('Listo:')}
 await actualizar()
 assert.equal(hechos().length,antesHecho+1)
 assert.ok(hechos().some(e=>e.summary.startsWith('✅')&&e.start.dateTime==='2030-04-02T07:00:00'))
 await pc.page.evaluate(async()=>{const {estado}=await import('/src/estado.js');estado.p.log.pop();render()})
 await actualizar()
 assert.equal(hechos().length,antesHecho)

 const movil=await dispositivo('Mozilla/5.0 (Linux; Android 15) Mobile')
 const [primero]=google.eventos.values()
 primero.extendedProperties.private.huella='distinta'
 const antes=google.escrituras
 await movil.sincronizar();await movil.texto('desde otro dispositivo (ordenador)')
 assert.equal(google.escrituras,antes)
 await movil.page.getByRole('button',{name:'Actualizar calendario'}).click()
 await movil.texto('Listo:')
 assert.equal([...google.eventos.values()].filter(e=>e.status!=='cancelled').length,total,'no duplica')

 await pc.page.route('https://www.googleapis.com/**',r=>r.fulfill({status:401,contentType:'application/json',body:'{}'}))
 await pc.sincronizar();await pc.texto('Google respondió 401')
 assert.deepEqual([...pc.errores,...movil.errores],[])
 console.log('Sincronización OK:',total,'eventos, sin duplicados')
}finally{await browser.close();await servidor.close()}
