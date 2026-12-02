# Flujo de colaboración FelinoArmy

## Fuente de sincronización

GitHub es la fuente de intercambio de código entre Claude y Manus. `main` representa la versión candidata a producción. Claude trabaja en ramas propias y entrega cambios mediante Pull Requests; Manus revisa, corrige, valida y decide cuándo fusionar y desplegar.

El repositorio privado usa el plan actual de GitHub, que no permite activar protección formal de ramas para este repositorio. Por eso el flujo se refuerza con CI, documentación y revisión explícita. No se debe asumir que un Pull Request está aprobado solo porque los checks pasen.

## Flujo recomendado

1. Actualizar la rama de trabajo desde `main`.
2. Crear una rama descriptiva, por ejemplo `claude/fix-comando-x`.
3. Implementar el cambio sin incluir secretos.
4. Ejecutar `pnpm install --frozen-lockfile`, `pnpm run typecheck` y `pnpm run build`.
5. Abrir un Pull Request hacia `main`.
6. Esperar la revisión de Manus.
7. Fusionar solamente después de la aprobación y de los checks correctos.
8. Desplegar producción únicamente desde el commit fusionado en `main`.

## Seguridad operativa

Los tokens de Discord, PostgreSQL, GitHub, TikTok y cualquier API deben vivir únicamente en los secretos del entorno de ejecución. Si un secreto aparece en un commit, detener el flujo, revocarlo y reemplazarlo antes de continuar.
