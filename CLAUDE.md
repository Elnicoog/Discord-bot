# Instrucciones para Claude y otros agentes de código

## Rol y alcance

Este repositorio contiene el bot FelinoArmy y sus componentes asociados. Claude puede explorar y modificar cualquier archivo necesario del repositorio, crear ramas, abrir Pull Requests y responder a revisiones. Debe trabajar siempre en una rama distinta de `main`.

Manus es el agente principal de arquitectura y operación: revisa los cambios, ejecuta las validaciones finales, decide la fusión y controla los secretos y el despliegue de producción.

## Reglas obligatorias

1. Nunca trabajes directamente sobre `main`.
2. Nunca guardes tokens, contraseñas, cadenas de conexión, archivos `.env`, credenciales de Discord, claves de GitHub ni secretos de producción en el repositorio.
3. Antes de cambiar comportamiento del bot, revisa el flujo de arranque, el modo de instancia única y los trabajos programados para no crear conexiones Discord duplicadas.
4. Mantén los cambios pequeños y explica en el Pull Request el motivo, los archivos afectados, los riesgos y las pruebas ejecutadas.
5. No borres datos persistentes ni cambies migraciones destructivas sin describir el impacto y obtener revisión de Manus.
6. No despliegues directamente a producción desde una rama de trabajo.

## Validación local

Usa Node.js y pnpm. Antes de solicitar revisión, ejecuta:

```bash
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
```

Si el área modificada tiene pruebas específicas, ejecútalas también y anota el resultado en el Pull Request. No inventes comandos que no existan en el `package.json` actual.

## Pull Requests

El Pull Request debe incluir:

- Resumen funcional.
- Motivo del cambio.
- Riesgos y posibles efectos en Discord, base de datos o producción.
- Comandos de validación y resultados.
- Indicación expresa de si necesita migración, secreto, variable de entorno o despliegue.

Si un cambio afecta secretos, despliegue, arquitectura de instancia única o datos de producción, detente y solicita revisión de Manus.
