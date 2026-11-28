# MallaHub — Backend

API de **MallaHub**, plataforma colaborativa de conocimiento académico de [EDUVLT](https://github.com/eduvlt).
El frontend vive en [`eduvlt/MallaHub`](https://github.com/eduvlt/MallaHub).

## Stack

| Pieza | Tecnología |
|---|---|
| Framework | NestJS 12 (ESM, adaptador Express) |
| Arquitectura | Monolito modular, hexagonal + DDD (verificada con dependency-cruiser) |
| Base de datos | PostgreSQL 17 + Prisma 7 (`@prisma/adapter-pg`) |
| Autenticación | Better Auth: correo + contraseña, código de verificación por correo, roles |
| Validación | Zod (`StandardSchemaValidationPipe`) |
| Documentación | OpenAPI en `/api/docs` (solo fuera de producción) |
| Archivos | `@nestjs/storage` (disco local, migrable a S3) |
| Correo | SMTP (nodemailer) detrás del puerto `MailSender` |
| Logs | pino (`nestjs-pino`) |
| Tests | Vitest (unitarios + e2e contra PostgreSQL) |
| Lint / formato | oxlint + Prettier |

## Desarrollo local

Requisitos: Node 24+, pnpm 11 y PostgreSQL (Docker o `prisma dev`).

```bash
pnpm install
cp .env.example .env          # completa BETTER_AUTH_SECRET (openssl rand -base64 32)

# Base de datos: con Docker…
docker compose up -d
# …o sin Docker (Postgres local de Prisma). Ver los comentarios de .env.example.
pnpm exec prisma dev --name mallahub --detach

pnpm db:deploy                # aplica las migraciones
pnpm start:dev                # http://localhost:4000/api
```

- Sin `SMTP_HOST`, los códigos de verificación aparecen en el log de la API.
- Salud: `GET /api/health/live` (proceso) y `GET /api/health/ready` (base de datos).
- Documentación interactiva: http://localhost:4000/api/docs. El frontend genera sus tipos desde `/api/docs-json`.

## Scripts

| Script | Qué hace |
|---|---|
| `pnpm start:dev` | API con recarga |
| `pnpm build` | Genera Prisma y compila a `dist/` |
| `pnpm test` / `pnpm test:e2e` | Tests unitarios / end-to-end (e2e requiere la base con migraciones) |
| `pnpm lint` / `pnpm typecheck` | Chequeos estáticos |
| `pnpm arch` | Verifica las reglas de arquitectura |
| `pnpm db:migrate` | Crea y aplica una migración en desarrollo |
| `pnpm db:deploy` | Aplica migraciones pendientes |
| `pnpm db:studio` | Explorador visual de la base de datos |
| `pnpm user:role <correo> <rol>` | Asigna `user`, `moderator` o `admin` (requiere `pnpm build`) |
| `pnpm auth:schema` | Vista previa del esquema de Better Auth tras cambiar sus plugins |

## Arquitectura

Monolito modular con arquitectura hexagonal y DDD. Cada *bounded context* es un módulo con cuatro capas, y las dependencias apuntan hacia adentro:

```text
src/
├── modules/
│   └── identity/                  # Fase 1: cuentas, roles, verificación de estudiantes
│       ├── domain/                # Email, Role, UserAccount, InstitutionalDomain, StudentVerification
│       ├── application/use-cases/ # VerifyStudentFromEmail, GetMyProfile, AssignRole
│       ├── infrastructure/        # repositorios Prisma, configuración de Better Auth
│       ├── presentation/          # GET /api/me, comando user:role
│       └── index.ts               # API pública del módulo
├── shared/                        # kernel compartido: base de dominio, puertos e infraestructura
├── app.module.ts
└── main.ts
prisma/schema/                     # un archivo .prisma por módulo
infra/                             # Nginx, backups y guía de despliegue en el servidor
```

Las reglas completas están en [`AGENTS.md`](AGENTS.md); `pnpm arch` las verifica en CI.

## Autenticación

1. Registro con correo y contraseña → se envía un código de 6 dígitos al correo.
2. Con el código (`POST /api/auth/email-otp/verify-email`) la cuenta se activa y queda con sesión iniciada. Antes de eso no se puede iniciar sesión.
3. Si el correo es de un dominio institucional (hoy `@utec.edu.pe`), la cuenta queda como **estudiante verificado** de esa institución.
4. Los roles `moderator` y `admin` solo se asignan desde el servidor:
   ```bash
   pnpm user:role persona@utec.edu.pe admin
   # en el entorno de despliegue:
   docker compose -f docker-compose.prod.yml run --rm api node dist/modules/identity/presentation/cli/set-role.cli.js persona@utec.edu.pe admin
   ```

## Despliegue

GitHub Actions publica la imagen `ghcr.io/eduvlt/mallahub-backend` en cada push a `main`. El servidor de despliegue la ejecuta con `docker-compose.prod.yml` detrás de Nginx y Cloudflare Tunnel. Guía paso a paso en [`infra/README.md`](infra/README.md).

## Licencia

Copyright © 2026 EDUVLT y colaboradores.

El código se distribuye bajo la [GNU Affero General Public License v3.0 o posterior](LICENSE) (`AGPL-3.0-or-later`). Puedes usarlo, modificarlo y desplegarlo, también con fines comerciales; si ofreces una versión modificada a través de una red, debes poner su código fuente a disposición de sus usuarios.

La documentación se publica bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Los materiales académicos publicados en la plataforma conservan la licencia y los derechos de cada recurso.

Para contribuir, lee [CONTRIBUTING.md](CONTRIBUTING.md) (los commits requieren firma DCO: `git commit -s`).
