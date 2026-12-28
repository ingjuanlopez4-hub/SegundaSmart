# SegundaSmart

Lee [AGENTS.md](AGENTS.md) para el alcance y las reglas permanentes. [LOOP.md](LOOP.md) describe el ciclo autónomo.

- Estado y siguiente tarea: la cabecera de [PROGRESS.md](PROGRESS.md). Bloqueos en [docs/BLOCKERS.md](docs/BLOCKERS.md), iteraciones en [docs/LOOP_LOG.md](docs/LOOP_LOG.md).
- Arquitectura y decisiones: [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) y [docs/DECISIONES.md](docs/DECISIONES.md).

## Verificar

Define `DATABASE_URL=file:./test.db` y `VERCEL=0`. Ejecuta `npm run db:generate`, `npm run lint`, `npm run typecheck`, `npm test` y `npm run build`. Compila aparte de las pruebas: en paralelo, el caso del PNG grande puede exceder su tiempo.

## Al cambiar el esquema

Agrega la migración en `prisma/migrations` y regístrala en los dos ejecutores de `scripts/database-migration.mjs`. Prefiere tablas nuevas a columnas nuevas y evita `;` dentro de literales. Cubre la actualización de una base con datos en `src/lib/database-migration.test.ts`.
