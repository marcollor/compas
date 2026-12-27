// Carga el planificador de la versión de un solo archivo, para comparar.
import fs from 'node:fs'
export function planOriginal():(p:any,hoy?:string)=>any{
 const script=fs.readFileSync(new URL('../referencia/version-nueva.html',import.meta.url),'utf8').split('<script>')[1].split('</script>')[0]
 const ayudas=script.split('\n').filter(l=>/^const (sum|day|mins|distance|h|clock|weekday)=/.test(l)).join('\n')
 const cuerpo=script.slice(script.indexOf('function examCuts'),script.indexOf('const btn='))
 return new Function(ayudas+'\n'+cuerpo+'\nreturn plan')() as any
}
