# AGENTS.md

## Proyecto

API de **MallaHub**, primer proyecto de EDUVLT. La propuesta completa está en el repositorio de la organización; resumen técnico:

- NestJS 12 (ESM, adaptador Express) + Prisma 7 (`prisma-client`, adaptador `@prisma/adapter-pg`) + PostgreSQL 17.
- El frontend (Next.js en Vercel) vive en otro repositorio y genera sus tipos desde el OpenAPI de esta API (`/api/docs-json`, solo fuera de producción).
- Monolito modular: un módulo Nest por dominio (identidad, académico, recursos, moderación, planificador). La lógica de negocio no depende de controladores ni de Prisma directamente cuando se pueda evitar.
- Todas las rutas cuelgan de `/api`. Salud: `/api/health/live` y `/api/health/ready`.
- Variables de entorno validadas con Zod en `src/config/env.ts`; agregar ahí cualquier variable nueva.
- Archivos: `@nestjs/storage` (disco `resources`). La base de datos guarda solo la clave, nunca el binario. Descargas con `X-Accel-Redirect: /_files/<clave>` (ver `infra/nginx`).
- Correo: inyectar `MailSender` (`src/mail`). Hoy es `ConsoleMailSender`; el proveedor real está pendiente.
- Despliegue: imagen en GHCR → VPS con `docker-compose.prod.yml`, detrás de Nginx y Cloudflare Tunnel. Ver `infra/README.md`.

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent all`, which also updates them.

Nest has first-party packages for many needs (config, terminus, throttler, storage, mail, schedule, authorization...). Check them before adding another library or writing your own.

Validation uses Zod through `StandardSchemaValidationPipe` (registered globally in `main.ts`): `@Body({ schema })`, `@Query({ schema })`, `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). Do not add `class-validator`.

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

Unit tests sit beside the code as `*.spec.ts` and e2e tests are in `test/` (`pnpm test`, `pnpm test:e2e`). When a task says nothing about tests, cover the behaviour you change with focused tests rather than adding broad e2e suites.
