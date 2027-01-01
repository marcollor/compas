# Arquitectura

```
src/
  modelo/          tipos, plan, series de huecos y utilidades (TypeScript)
  planificador/    reparto, repasos, equilibrio y recortes (TypeScript, sin pantalla)
  seguimiento/     sesiones hechas, cronómetro y previsión diaria
  estadisticas/    avance, racha y ritmo por examen
  almacenamiento/  IndexedDB, localStorage, historial y copias
  intercambio/     importar y exportar JSON e ICS
  sincronizacion/  Google Calendar: comparar, escribir y diálogo
  calendario/      escala, fechas, arrastre y vistas
  pantallas/       inicio, asistente, hoy, presupuesto, ajustes…
  interfaz/        diálogos y avisos
  pwa/             instalación en Android
  estado.js        estado compartido de la sesión
  puente.js        funciones que llaman los botones generados como HTML
  main.js          arranque
public/            manifiesto, iconos y service worker
pruebas/           pruebas y datos inventados
referencia/        la versión de un solo archivo, para comparar
```

## Reglas

- `modelo` y `planificador` no usan la pantalla ni el almacenamiento.
- No cambies el nombre de la base `CompasEstudio`, las claves `compas:`, `estudioV2` y `estudioPlan`, ni los campos del JSON: hay planes guardados que los usan.
- El resultado de compilar debe seguir abriéndose con `file://`.
- Las pantallas no llaman a `plan()`: `render` muestra al momento una puesta al día (`planificador/provisional`) y el cálculo va en un trabajador incrustado (`planificador/segundo-plano`). Quien necesite el plan definitivo espera a `upToDate()`.
- `plan.hoy` guarda las sesiones de hoy (`planificador/hoy`).
- `plan.previsto` guarda las sesiones previstas de cada día; lo que pasa sin marcar se sigue viendo en su día (`sinMarcar`).

## Lo que queda por mejorar

La separación movió el código sin cambiar lo que hace. Quedan pendientes, por este orden:

1. Sustituir `estado.js` y `puente.js` por eventos y funciones que reciban lo que necesitan.
2. Partir las funciones largas (`buildSchedule`, `settings`, `render`).
3. Pasar a TypeScript el resto y activar el modo estricto.
4. Retirar `referencia/` y la comparación con ella cuando el comportamiento deba cambiar.
