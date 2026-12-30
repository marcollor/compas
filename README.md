# Compás · Planificador de exámenes

Indicas tus exámenes, tus horas libres y lo que necesita cada tema, y Compás reparte el estudio en un calendario. Funciona sin servidor y sin cuenta: los planes se guardan en el navegador.

## Usarla

- **En el PC:** ejecuta `npm run build` y abre `dist/index.html` con doble clic. Es un único archivo.
- **En Android:** publicada en una web con HTTPS, se instala desde Chrome y funciona sin conexión. Todavía no está publicada.

Los planes no se sincronizan entre dispositivos. Para pasarlos de uno a otro, expórtalos a JSON e impórtalos.

## Mezcla de asignaturas

Si todo cabe pero solo con tramos más largos que el máximo seguido, Compás busca otro reparto que mezcle asignaturas cada día. Lo usa solo si todo sigue cabiendo y baja el tiempo por encima del máximo.

## Completar una columna antes de seguir

En «Presupuesto», cada asignatura permite marcar columnas que hay que terminar en todos sus temas antes de empezar el resto (por ejemplo, toda la teoría antes de los ejercicios). La marca prevalece sobre la alternancia entre columnas de esa asignatura. Las demás asignaturas no cambian y los repasos siguen en su fecha.

## Cambios y cálculo del plan

El plan se calcula en otro hilo dos segundos después del último cambio; mientras tanto, lo que puede variar lleva un símbolo de carga. Las sesiones ya previstas para hoy no se mueven al cambiar otra cosa. Se recalculan si cambias las franjas o las pausas de hoy, o con «Recolocar desde ahora», «Recuperar hueco» o «Reorganizar hoy».

## Apuntar estudio a mano

«Añadir estudio» (en «Hoy») y «＋ Estudio» (en «Calendario») apuntan cualquier actividad con su hora de inicio y de fin, aunque no hayas terminado. Si pisa algo ya registrado, pregunta antes de sustituirlo. «Hice otra cosa» cambia una sesión que ya ha empezado, y «Corregir» → «Cambiar actividad u hora» rehace un registro.

## Google Calendar

«Sincronizar» copia lo ya estudiado (marcado con ✅, a la hora apuntada), las sesiones pendientes y los exámenes del plan abierto a un calendario llamado «Compás», en la cuenta de Google que elijas en ese momento. Va en un solo sentido: lo que cambies en Google se sobrescribe. Para verlo sin poder editarlo, usa una cuenta aparte y comparte ese calendario con tu cuenta habitual con «Ver todos los detalles».

- Solo funciona en la versión web (HTTPS), no al abrir el archivo con doble clic.
- El calendario refleja un plan: el último sincronizado. Antes de sustituir lo que envió otro dispositivo u otro plan, avisa.
- Cada actividad es un evento propio (en la app y en el `.ics` siguen agrupadas), con un aviso al empezar. Google guarda los avisos por cuenta: en la cuenta con la que compartes el calendario hay que activarlos en los ajustes de «Compás».
- El estudio hecho sigue a sus correcciones y borrados. El de otros planes (otro nombre o fecha de inicio) se conserva.
- Las sesiones pasadas que no se registraron desaparecen. Lo anotado sin hora, por ejemplo en Presupuesto, no aparece.
- Permisos: crear calendarios propios y gestionar sus eventos (`calendar.app.created`) y ver la lista de calendarios (`calendar.calendarlist.readonly`), para encontrar el de Compás desde otro dispositivo.
- El ID de cliente OAuth está en `src/sincronizacion/config.ts`. Es público; no hay ningún secreto.

## Desarrollo

Requiere Node.js 22 o posterior y Google Chrome para las pruebas de navegador.

```sh
npm install
npm run dev        # servidor local con recarga, solo para programar
npm run build      # genera dist/
npm run tipos      # comprueba TypeScript
npm test           # pruebas del planificador
npm run e2e        # compara en el navegador con la versión de un solo archivo
npm run comprobar  # todo lo anterior salvo dev
```

Más detalle en [la arquitectura](docs/ARQUITECTURA.md) y en [cómo contribuir](CONTRIBUTING.md).

## Privacidad

El repositorio es público. No subas planes, calendarios ni exportaciones reales. Las pruebas usan datos inventados.
