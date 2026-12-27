# Compás · Planificador de exámenes

Indicas tus exámenes, tus horas libres y lo que necesita cada tema, y Compás reparte el estudio en un calendario. Funciona sin servidor y sin cuenta: los planes se guardan en el navegador.

## Usarla

- **En el PC:** ejecuta `npm run build` y abre `dist/index.html` con doble clic. Es un único archivo.
- **En Android:** publicada en una web con HTTPS, se instala desde Chrome y funciona sin conexión. Todavía no está publicada.

Los planes no se sincronizan entre dispositivos. Para pasarlos de uno a otro, expórtalos a JSON e impórtalos.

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
