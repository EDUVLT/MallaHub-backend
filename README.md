# MallaHub — Backend

API de **MallaHub**, plataforma colaborativa de conocimiento académico de [EDUVLT](https://github.com/eduvlt).
El frontend vive en [`eduvlt/MallaHub`](https://github.com/eduvlt/MallaHub).

## Stack

| Pieza | Tecnología |
|---|---|
| Framework | NestJS 12 (ESM, adaptador Express) |
| Base de datos | PostgreSQL 17 + Prisma 7 (`@prisma/adapter-pg`) |
| Validación | Zod (`StandardSchemaValidationPipe`) |
| Documentación | OpenAPI en `/api/docs` (solo fuera de producción) |
| Archivos | `@nestjs/storage` (disco local, migrable a S3) |
| Logs | pino (`nestjs-pino`) |
| Tests | Vitest |
| Lint / formato | oxlint + Prettier |

## Desarrollo local

Requisitos: Node 24+, pnpm 11, y PostgreSQL (Docker o `prisma dev`).

```bash
pnpm install
cp .env.example .env

# Base de datos: con Docker…
docker compose up -d
# …o sin Docker (Postgres local de Prisma; copia la URL que imprime a DATABASE_URL)
pnpm exec prisma dev

pnpm db:migrate      # aplica migraciones (cuando existan modelos)
pnpm start:dev       # http://localhost:4000/api
```

- Salud: `GET /api/health/live` (proceso) y `GET /api/health/ready` (base de datos).
- Documentación interactiva: http://localhost:4000/api/docs. El frontend genera sus tipos desde `/api/docs-json`.

## Scripts

| Script | Qué hace |
|---|---|
| `pnpm start:dev` | API con recarga |
| `pnpm build` | Genera Prisma y compila a `dist/` |
| `pnpm test` / `pnpm test:e2e` | Tests unitarios / end-to-end |
| `pnpm lint` / `pnpm typecheck` | Chequeos estáticos |
| `pnpm db:migrate` | Crea y aplica una migración en desarrollo |
| `pnpm db:deploy` | Aplica migraciones pendientes (producción) |
| `pnpm db:studio` | Explorador visual de la base de datos |

## Estructura

```text
src/
├── config/      # Variables de entorno validadas con Zod
├── prisma/      # PrismaService (global)
├── health/      # /api/health/live y /api/health/ready
├── storage/     # Discos de archivos
├── mail/        # MailSender (proveedor pendiente; hoy escribe en el log)
├── generated/   # Cliente de Prisma (generado, no versionado)
├── app.module.ts
└── main.ts
prisma/          # schema.prisma y migraciones
infra/           # Nginx, backups y guía de despliegue en el VPS
```

Los módulos de dominio (identidad, académico, recursos, moderación, planificador) se agregan por fases según el roadmap.

## Despliegue

GitHub Actions publica la imagen `ghcr.io/eduvlt/mallahub-backend` en cada push a `main`. El VPS la ejecuta con `docker-compose.prod.yml` detrás de Nginx y Cloudflare Tunnel. Guía paso a paso en [`infra/README.md`](infra/README.md).

## Licencia

Copyright © 2026 EDUVLT y colaboradores.

El código se distribuye bajo la [GNU Affero General Public License v3.0 o posterior](LICENSE) (`AGPL-3.0-or-later`). Puedes usarlo, modificarlo y desplegarlo, también con fines comerciales; si ofreces una versión modificada a través de una red, debes poner su código fuente a disposición de sus usuarios.

La documentación se publica bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Los materiales académicos publicados en la plataforma conservan la licencia y los derechos de cada recurso.

Para contribuir, lee [CONTRIBUTING.md](CONTRIBUTING.md) (los commits requieren firma DCO: `git commit -s`).
