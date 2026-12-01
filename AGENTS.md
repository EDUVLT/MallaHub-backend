# AGENTS.md

## Proyecto

API de **MallaHub**, primer proyecto de EDUVLT. La propuesta completa está en el repositorio de la organización; resumen técnico:

- NestJS 12 (ESM, adaptador Express) + Prisma 7 (`prisma-client`, adaptador `@prisma/adapter-pg`) + PostgreSQL 17.
- El frontend (Next.js en Vercel) vive en otro repositorio y genera sus tipos desde el OpenAPI de esta API (`/api/docs-json`, solo fuera de producción).
- Todas las rutas cuelgan de `/api`. Salud: `/api/health/live` y `/api/health/ready`.
- Variables de entorno validadas con Zod en `src/shared/infrastructure/config/env.ts`; agregar ahí cualquier variable nueva.
- Despliegue: imagen en GHCR → servidor de despliegue con `docker-compose.prod.yml`, detrás de Nginx y Cloudflare Tunnel. Ver `infra/README.md`.

## Arquitectura: monolito modular, hexagonal + DDD

**Obligatoria.** `pnpm arch` (dependency-cruiser, `.dependency-cruiser.cjs`) la verifica y CI falla si se rompe.

```text
src/
├── modules/<contexto>/            # un bounded context: identity, academic, resources, discussions, moderation, planner
│   ├── domain/                    # entidades, value objects, reglas, errores, puertos de repositorio
│   ├── application/use-cases/     # casos de uso: clases planas que reciben puertos por constructor
│   ├── infrastructure/            # adaptadores salientes (Prisma, Better Auth, servicios externos)
│   ├── presentation/{http,cli}/   # adaptadores entrantes (controladores, comandos)
│   ├── <contexto>-core.module.ts  # cableado puerto → adaptador y casos de uso (useFactory)
│   ├── <contexto>.module.ts       # módulo Nest público: core + controladores
│   └── index.ts                   # API pública del módulo
└── shared/
    ├── domain/                    # Entity, ValueObject, DomainError, IdGenerator
    ├── application/ports/         # puertos transversales: MailSender, Clock
    └── infrastructure/            # config, Prisma, correo, logs, salud, filtro de errores
```

Reglas:

- `domain/` no importa nada fuera de su dominio y `shared/domain` (ni Nest, ni Prisma, ni zod).
- `application/` depende solo de `domain/` y `shared/{domain,application}`. Los casos de uso **no** llevan `@Injectable`; se construyen con `useFactory` en `<contexto>-core.module.ts`.
- `presentation/` llama casos de uso; no importa `infrastructure/`.
- Un módulo usa otro solo a través de su `index.ts` (o eventos de dominio). `shared/` no conoce módulos.
- Los errores de negocio extienden `DomainError` (con `kind`); `DomainErrorFilter` los traduce a HTTP.
- Esquema de Prisma: un archivo por módulo en `prisma/schema/`. Los ids de entidades nuevas los da `IdGenerator`.
- DDD táctico donde hay reglas reales (verificación, contribuciones, moderación, mallas con prerrequisitos); para lecturas simples basta caso de uso + repositorio.

## Módulo identity (Fase 1)

- Better Auth es un adaptador de infraestructura (`modules/identity/infrastructure/auth`). Rutas en `/api/auth/*`; registra un **guard global**: toda ruta exige sesión salvo `@AllowAnonymous()` (`Public` en `modules/identity/index.ts`).
- Registro con correo y contraseña; la cuenta no puede iniciar sesión hasta confirmar el correo con un código de 6 dígitos (plugin `emailOTP`). Después, el inicio de sesión es solo correo + contraseña.
- Al confirmar el correo, el hook de Better Auth llama al caso de uso `VerifyStudentFromEmail`: si el dominio está en `institutional_domain` (hoy `utec.edu.pe`), la cuenta queda como estudiante verificado.
- Roles `user` / `editor` / `moderator` / `admin` (plugin admin). `editor` gestiona `/api/admin/academic/*`, sin acceso a moderación ni al equipo. Admins gestionan roles en `GET /api/admin/team`, `GET /api/admin/users?query=`, `PUT /api/admin/users/:id/role` y consultan `GET /api/admin/team/history`. El registro rechaza el campo `role`. `pnpm user:role <correo> <rol>` sigue siendo la forma de crear el primer admin.
- Cada cambio de rol HTTP o CLI se registra en `role_change` en la misma transacción; el historial es solo de adición. Se revocan las sesiones del destinatario para que el nuevo rol se aplique al volver a iniciar sesión. No se permite cambiar el rol propio ni quitar al último admin.
- Si cambian los plugins de Better Auth: `pnpm auth:schema` genera una vista previa y se copian las diferencias a `prisma/schema/identity.prisma`.
- **Eliminar cuenta:** `POST /api/auth/delete-user` (Better Auth `user.deleteUser`), siempre con `password` (hook en `username.ts`). En cascada se borran sesiones, verificación y planes; recursos, reportes y entradas de moderación quedan sin autor (`onDelete: SetNull`).
- Correo: puerto `MailSender`. SMTP si `SMTP_HOST` está definido (producción: Gmail `eduvolt.org@gmail.com` con contraseña de aplicación); si no, se escribe en el log.

## Salud y monitoreo

- `/api/health/live` (proceso vivo), `/api/health/ready` (base de datos; Nginx solo lo sirve al propio servidor) y `/api/health/ops` (base de datos, disco y antigüedad del último backup en `BACKUPS_DIR`; exige `X-Monitor-Token` = `MONITOR_TOKEN`, si no 404).
- `.github/workflows/monitor.yml` lo consulta cada 15 min y abre/cierra un issue `monitoreo`. Detalles y respuesta a incidentes en `infra/README.md`.

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent all`, which also updates them.

Nest has first-party packages for many needs (config, terminus, throttler, storage, mail, schedule, authorization...). Check them before adding another library or writing your own.

Validation uses Zod through `StandardSchemaValidationPipe` (registered globally in `main.ts`): `@Body({ schema })`, `@Query({ schema })`, `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). Do not add `class-validator`.

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

Unit tests sit beside the code as `*.spec.ts` and e2e tests are in `test/` (`pnpm test`, `pnpm test:e2e`). When a task says nothing about tests, cover the behaviour you change with focused tests rather than adding broad e2e suites.

## Módulo academic (Fase 2)

- Modelo: `Country` → `University` → `Program` (carrera) → `Curriculum` (malla, una versión: 2021, 2025...). `Course` es el curso como concepto de la universidad; `CurriculumCourse` es su aparición en una malla (ciclo, créditos, obligatorio/electivo). Un electivo sin curso fijo es una entrada con `label` y sin `courseId`.
- El código que se muestra pertenece a `CurriculumCourse`: puede cambiar entre mallas aunque compartan `Course`; las lecturas respaldan códigos antiguos con `course.code`.
- `Curriculum` es el agregado con las reglas (`domain/model/curriculum.ts`): un curso una vez por malla; prerrequisito = otra entrada de la **misma malla** y de un **ciclo anterior** (eso también impide ciclos); mover un curso de ciclo no puede romper prerrequisitos; publicar exige cursos; `official` exige `sourceUrl` y nunca se asigna solo.
- Requisitos de una entrada = sus prerrequisitos (todos, Y lógico) **y**, opcionalmente, `minCredits`: créditos aprobados mínimos para llevarlo.
- Lecturas por `AcademicQueries` (CQRS ligero, sin pasar por agregados). Público: `/api/academic/*`, solo mallas `published`. Gestión: `/api/admin/academic/*`, `@Roles(['editor', 'admin'])`, incluye borradores.
- Importar una malla: `pnpm academic:import <archivo.json>` (formato `CurriculumImport`, ejemplos en `data/curricula/`). Crea universidad y carrera si no existen, reutiliza cursos por código o nombre y deja la malla en borrador salvo `publish: true`. No se guardan notas ni datos personales.
- Los espacios electivos pueden pertenecer a un `ElectiveGroup` de la misma malla (`restricted` con opciones o `free` para cualquier curso de la universidad). `Curriculum` valida nombres únicos, cursos no obligatorios como opciones y prerrequisitos de la misma malla. El importador acepta grupos, opciones y concentraciones; `pnpm academic:group-electives <id|--all-drafts>` agrupa etiquetas existentes sin duplicar grupos. La vista pública incluye grupos y concentraciones.
- **Propuestas de electivos** (`ElectiveProposal`): estudiantes verificados y el equipo proponen un curso (existente o por nombre y código) para un grupo `restricted` de una malla publicada: `POST /api/academic/elective-proposals`, `GET .../mine`. Queda `pending`; se rechaza si el curso ya está en la malla, ya es opción o ya hay otra pendiente igual (máx. 10 pendientes por cuenta). Editores y admins revisan en `/api/admin/academic/elective-proposals?status=` y `/:id/accept` (agrega la opción con `EditCurriculum.addOption`, creando el curso si no existía) o `/:id/reject` (motivo obligatorio, lo ve quien propuso). El cableado vive en `academic.module.ts` (necesita identity); `AcademicCoreModule` no carga autenticación para los CLI.
- Las cargas de una malla piden electivos y concentraciones en consultas aparte (`withExtras`): con todo en un `include`, la base local de desarrollo (PGlite) se cae.

## Módulo resources (Fase 3)

### Unión de cursos entre mallas

`MergeCourses` vive en application de academic y depende del puerto `CourseMergeRepository`.
Su adaptador Prisma en infrastructure de academic coordina, en una sola transacción
serializable, los cambios de claves foráneas de academic, resources, discussions,
planner y el destino polimórfico de reportes. Es una operación administrativa de
integridad de datos entre contextos; no importa código de esos módulos. La vista
previa y la confirmación inspeccionan las mismas reglas; la confirmación vuelve a
comprobar conflictos dentro de la transacción. Opciones y concentraciones repetidas
se eliminan antes de mover el resto. `course_merge` conserva quién unió qué y cuándo
sin FK al curso origen, que se borra. Al añadir una nueva referencia a `course.id`,
actualizar este coordinador y su vista previa.
Las entradas históricas de `moderation_entry` se conservan sin cambios: son
instantáneas de solo adición, y `course_merge` permite rastrear el antiguo id.

- `Resource` (`domain/model/resource.ts`) es el agregado: un recurso pertenece a un curso. Tipos (`kind`, qué es): sílabo, apuntes, diapositivas, ejercicios, examen, proyecto, bibliografía, video, herramienta y otro. Cualquier tipo llega como archivo o como enlace.
- `Resource.curriculumId` es opcional: si existe, la malla debe estar publicada y contener el curso. Al filtrar por malla se incluyen también los recursos generales (`null`).
- Licencia obligatoria, decidida por la procedencia (`authorship`):
  - `own` / `third_party`: licencia abierta (Creative Commons o CC0); de terceros exige autor y fuente.
  - `institution`: solo sílabos, con fuente → `institutional`.
  - `instructor`: material de clase del docente (p. ej. una PPT de Canvas). Exige su nombre y cómo consta su permiso (`permissionEvidence`, solo lo ve moderación) → `instructor-permission`.
  - `external`: enlace (`url` http/https), sin archivo ni licencia; MallaHub no aloja nada. Es lo que distingue un enlace, no el tipo. Se publica tras revisión, igual que un archivo.
- Quién aporta: estudiantes verificados, moderadores y admins. Todo queda `pending` hasta que moderación lo aprueba o rechaza (con motivo). Quien es estudiante verificado **y** admin se autoaprueba.
- Archivos: PDF, PNG, JPG, WebP, DOCX, PPTX, XLSX y ZIP, hasta `UPLOAD_MAX_MB` (20). Los bytes **no pasan por el frontend** (Vercel recorta los cuerpos):
  1. `POST /api/resources` crea el recurso en estado `uploading` y devuelve un enlace firmado de subida (15 min).
  2. El navegador hace `PUT` directo a `FILES_PUBLIC_URL` (`/api/files`).
  3. `POST /api/resources/:id/complete`: el servidor comprueba tamaño y firma de bytes; si no coinciden borra archivo y recurso.
- Descarga: `GET /api/resources/:id/download` redirige (302) a un enlace firmado de 5 min. Lo no aprobado solo lo ven quien lo subió y moderación; para los demás es 404.
- Almacenamiento: `@nestjs/storage` (`LocalDisk` en `STORAGE_ROOT/resources`); firma con `FILES_SIGNING_KEY` (o derivada de `BETTER_AUTH_SECRET`). Los tests e2e usan `InMemoryDisk`.
- Vista previa: `GET /api/resources/:id/preview` devuelve un enlace firmado en línea (solo PDF e imágenes); `/api/files` responde con `Cross-Origin-Resource-Policy: cross-origin` para que el frontend lo muestre.
- Limpieza (`@nestjs/schedule`, cada hora): borra subidas sin confirmar de más de 2 h y archivos que ya no pertenecen a ningún recurso.
- Estados: `uploading` → `pending` → `approved` / `rejected`; `approved`/`pending` → `withdrawn` (retiro, reversible). Las decisiones las expone el módulo moderation.
- Votos de recursos aprobados: una cuenta con correo confirmado puede votar `up`/`down`, repetir retira el voto y el valor contrario lo cambia; el autor no vota. `PUT /api/resources/:id/vote` devuelve conteos y voto propio; `GET /api/resources/my-votes?courseId=` devuelve los votos de la sesión. La lista pública incluye conteos.

## Módulo discussions (debates)

- Debates por curso: `Thread` (tema: título + mensaje) y `Reply` (respuestas **planas**, sin anidar ni votos). Reglas comunes en `domain/model/post.ts`.
- Leer es público. Escriben (temas y respuestas) solo estudiantes verificados, moderadores y admins (`canPost`, mismo criterio que aportar recursos). Solo sobre cursos de mallas publicadas.
- Se publica **al instante**; moderación actúa después, por reportes. Límite de escritura: 20 mensajes cada 10 min.
- Estados: `visible` → `deleted` (su autor lo borra) o `removed` (moderación lo retira tras un reporte). Un tema no visible desaparece de la lista y su página da 404; una respuesta no visible conserva su lugar sin texto ni autor.
- `lastActivityAt` ordena la lista: lo actualiza cada respuesta.
- API: `GET /api/discussions?courseId=`, `POST /api/discussions`, `GET /api/discussions/:id` (`isMine` marca lo que quien mira puede borrar), `POST /api/discussions/:id/replies`, `DELETE /api/discussions/:id`, `DELETE /api/discussions/replies/:id`.
- Expone `DiscussionQueries` y `RemovePost` a moderation; no depende de moderation.

## Módulo moderation (Fase 4)

- Reportes (`Report`, `domain/model/report.ts`): `POST /api/reports` con o sin sesión (un docente sin cuenta puede pedir un retiro y dejar un correo de contacto, que solo ve moderación). Límite propio: 5 por hora por IP. Solo lo público es reportable: recursos publicados, cursos y mallas publicadas, y temas y respuestas visibles de los debates. Motivos por tipo (`REASONS_FOR`): cursos y mallas solo «información incorrecta» u «otro»; los mensajes, todo salvo «archivo roto».
- Panel `/api/moderation/*` (`@Roles(['moderator', 'admin'])`): cola de pendientes, aprobar/rechazar/retirar/restaurar recursos, reportes abiertos y resolverlos (`withdrawn` retira el recurso o el mensaje; `corrected`; `dismissed`), junto con los demás abiertos sobre lo mismo.
- Historial (`moderation_entry`): cada decisión queda registrada; solo se agregan entradas. `seq` ordena las que comparten marca de tiempo.
- Indicadores (`/api/moderation/summary`, 30 días): pendientes, reportes abiertos, tiempo promedio de revisión y de resolución.
- Depende de resources (`ReviewResource`, `ResourceQueries`), discussions (`DiscussionQueries`, `RemovePost`) y academic solo por sus `index.ts`.

## Módulo planner (Fase 5)

- `StudyPlan` (una por usuario y malla publicada): estado de cada entrada (`pending` | `in_progress` | `completed` | `failed`), período opcional `AAAA-E` (E: 0 verano, 1 ciclo 1, 2 ciclo 2; `PERIOD_PATTERN`) y veces matriculado (`enrollment`, 1–9: 2 = bica, 3 = trica). Los pendientes sin período no se guardan.
- **Solo existe si el estudiante activó la sincronización** en el frontend; sin ella, el plan vive en su navegador y la API no sabe nada. `DELETE` lo borra (dejar de sincronizar). Se borra en cascada con la cuenta o la malla.
- `PUT /api/planner/plans/:curriculumId` reemplaza el plan completo con bloqueo optimista: `baseRevision: null` = activar (409 si ya existía, desde otro dispositivo); con número, 409 si cambió en otro dispositivo. El cliente decide qué versión conservar; el servidor nunca mezcla.
- Valida contra la malla vía `AcademicQueries` (solo publicadas; entradas de esa malla).
- Un espacio electivo puede guardar `chosenCourseId` aun pendiente y sin período. El servidor valida que sea curso de la universidad y, para grupos restringidos, una opción del grupo; no se repite un curso elegido en dos espacios.
