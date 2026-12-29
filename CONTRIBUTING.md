# Cómo trabajamos

## Ramas

- `main` está siempre estable y es lo que se publica. No se trabaja directamente sobre ella.
- Cada cambio va en una rama corta que sale de `main` y vuelve por *pull request*.
- Nombre: `tipo/descripcion-corta`, en minúsculas y sin tildes. Ejemplos: `feat/cronometro`, `fix/reparto-maraton`, `refactor/planificador`.
- Se fusiona con las pruebas en verde y con *squash merge*. Después se borra la rama.
- No hay rama `develop`.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/) en español:

```
tipo(módulo): descripción en imperativo
```

- **Tipos:** `feat`, `fix`, `refactor`, `test`, `docs`, `build`, `chore`.
- **Módulos:** `modelo`, `planificador`, `seguimiento`, `estadisticas`, `almacenamiento`, `importacion`, `sincronizacion`, `pantallas`, `pwa`. Se puede omitir si afecta a todo.
- Ejemplo: `fix(planificador): respeta el límite diario en los repasos`.
- Si rompe la compatibilidad con planes guardados, añade `!` tras el módulo y explícalo en el cuerpo.

Con *squash merge*, el título del *pull request* es el mensaje que queda en `main`, así que sigue el mismo formato.

## Versiones

Etiquetas `vX.Y.Z` ([SemVer](https://semver.org/lang/es/)) sobre `main`: `fix` sube Z, `feat` sube Y y un cambio incompatible sube X.

## Antes de pedir la fusión

`npm run comprobar` debe terminar sin errores.
