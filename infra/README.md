# Despliegue en el servidor

```text
Internet → Cloudflare → cloudflared (contenedor, red del host)
        → Nginx del host 127.0.0.1:8091
        → api 127.0.0.1:3200 → db (red interna de Docker, sin puertos publicados)
```

No se abren puertos en `ufw`: todo el tráfico público entra por el túnel.

## Estructura en el servidor

```text
/srv/mallahub/
├── app/        # docker-compose.prod.yml, .env, infra/backup/backup.sh
├── storage/    # archivos subidos (montado en la API y leído por Nginx)
└── backups/    # dumps locales (copiar fuera del servidor)
```

## Primera instalación

1. **Carpetas**
   ```bash
   sudo mkdir -p /srv/mallahub/{app,storage,backups}
   sudo chown -R 1000:1000 /srv/mallahub/storage   # usuario `node` del contenedor
   ```
2. **Archivos**: copia `docker-compose.prod.yml`, `.env.production.example` (renómbralo a `.env` y complétalo) e `infra/backup/backup.sh` a `/srv/mallahub/app/`.
3. **Túnel de Cloudflare**: en Zero Trust → Networks → Tunnels, crea un túnel, copia su token a `CLOUDFLARE_TUNNEL_TOKEN` y agrega un *public hostname* `api.<dominio>` → `http://127.0.0.1:8091`. Requiere que el dominio esté en Cloudflare.
4. **Nginx**
   ```bash
   sudo cp infra/nginx/mallahub-api.conf /etc/nginx/sites-available/mallahub-api
   sudo ln -s /etc/nginx/sites-available/mallahub-api /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```
5. **Imagen**: si el paquete de GHCR es privado, inicia sesión una vez con un token de solo lectura (`docker login ghcr.io`).
6. **Arranque**
   ```bash
   cd /srv/mallahub/app
   docker compose -f docker-compose.prod.yml pull
   docker compose -f docker-compose.prod.yml up -d db
   docker compose -f docker-compose.prod.yml run --rm api node_modules/.bin/prisma migrate deploy
   docker compose -f docker-compose.prod.yml up -d
   curl -s http://127.0.0.1:8091/api/health/ready
   ```
7. **Primer administrador**: regístrate en el sitio, confirma el código que llega al correo y luego, en el servidor:
   ```bash
   docker compose -f docker-compose.prod.yml run --rm api \
     node dist/modules/identity/presentation/cli/set-role.cli.js tu-correo@utec.edu.pe admin
   ```
   Para editores de mallas, el mismo comando con `editor`; para moderación, con `moderator`. Después, los admins pueden gestionar el equipo desde «Equipo».
8. **Backups y monitoreo**: copia también `infra/backup/verify-restore.sh`, `chmod +x backup.sh verify-restore.sh` y agrega `backup.sh` al cron de root (ver la cabecera del script). Luego sigue «Monitoreo» y «Backups» más abajo.

## Actualizar

```bash
cd /srv/mallahub/app
docker compose -f docker-compose.prod.yml pull api
docker compose -f docker-compose.prod.yml run --rm api node_modules/.bin/prisma migrate deploy
docker compose -f docker-compose.prod.yml up -d api
```

Para volver a una versión anterior, fija `API_TAG=<sha>` en `.env` y repite.

## Cambiar la URL pública de la API

El frontend llama a la API a través de los *rewrites* de Next.js (`/api/*` → `API_URL`), así que el
navegador solo ve el dominio del frontend: las cookies de sesión no dependen de la URL de la API.

1. En Cloudflare Zero Trust → Tunnels, cambia (o agrega) el *public hostname* al nuevo dominio,
   apuntando a `http://127.0.0.1:8091`.
2. En Vercel, actualiza `API_URL` del proyecto del frontend y vuelve a desplegarlo.
3. Comprueba: `curl https://<nueva-url>/api/health/live`.

Si lo que cambia es el dominio **del frontend**, además actualiza `BETTER_AUTH_URL` y `CORS_ORIGINS`
en `/srv/mallahub/app/.env` y reinicia con `docker compose -f docker-compose.prod.yml up -d api`.
Las sesiones abiertas se pierden (las cookies eran del dominio anterior); las cuentas no.

## Monitoreo

Tres capas, sin servicios externos de pago:

1. **Docker** reinicia los contenedores que se caen (`restart: unless-stopped`) y la imagen de la
   API trae un `HEALTHCHECK` (`docker ps` muestra `healthy` / `unhealthy`). Los logs rotan
   (10 MB × 3 por contenedor, `x-logging` en `docker-compose.prod.yml`).
2. **`GET /api/health/ops`** revisa base de datos, disco (< 90 % usado) y que el último
   `db-*.dump` tenga menos de 26 horas. Exige el header `X-Monitor-Token` (`MONITOR_TOKEN` en
   `.env`); sin él responde 404.
3. **GitHub Actions** (`.github/workflows/monitor.yml`, cada 15 minutos) llama a `/api/health/ops`,
   a la web en Vercel y a `/api/health/live` a través de Vercel. Si algo falla tres veces seguidas
   abre un issue con la etiqueta `monitoreo` (GitHub avisa por correo a quien siga el
   repositorio) y lo cierra solo cuando todo responde.

Configuración:

```bash
openssl rand -hex 32          # → MONITOR_TOKEN en /srv/mallahub/app/.env
docker compose -f docker-compose.prod.yml up -d api
gh secret set MONITOR_TOKEN -R EDUVLT/MallaHub-backend   # mismo valor
gh workflow run monitor.yml -R EDUVLT/MallaHub-backend   # prueba manual
```

Para recibir los avisos: en GitHub, *Watch → Custom → Issues* en el repositorio. Si GitHub
desactiva el cron por inactividad (60 días sin commits), se reactiva en la pestaña Actions.

Qué hacer ante un aviso:

| Falla | Revisar |
|---|---|
| `database` | `docker compose -f docker-compose.prod.yml ps` y `logs db` |
| `disk` | `df -h /`, `docker system df`; limpiar imágenes viejas con `docker image prune` |
| `backup` | `tail /var/log/mallahub-backup.log`; correr `./backup.sh` a mano |
| Web (Vercel) | panel de Vercel → Deployments |
| Reenvío de Vercel | `API_URL` en Vercel y el túnel: `docker compose … logs tunnel` |

## Backups

`backup.sh` (cron diario, 04:15) guarda en `/srv/mallahub/backups` un `pg_dump` de la base de
datos (comprobado con `pg_restore --list`) y un `.tar.gz` de `/srv/mallahub/storage`; conserva
14 días.

**Probar que se pueden restaurar** (al menos una vez al mes): `./verify-restore.sh` carga el
último dump en un PostgreSQL temporal sin red, cuenta usuarios, mallas, recursos y planes, y lo
borra. No toca producción.

**Restaurar de verdad** (pérdida de datos):

```bash
cd /srv/mallahub/app
docker compose -f docker-compose.prod.yml stop api
docker compose -f docker-compose.prod.yml exec -T db sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' \
  < /srv/mallahub/backups/db-<fecha>.dump
tar -C /srv/mallahub -xzf /srv/mallahub/backups/storage-<fecha>.tar.gz   # archivos
docker compose -f docker-compose.prod.yml up -d api
```

**Copia fuera del servidor (pendiente):** un backup en el mismo disco no protege si se pierde el
servidor. Con una cuenta de Cloudflare R2 o Backblaze B2: instalar `rclone`, crear un remoto
(`rclone config`) y definir `BACKUP_REMOTE=<remoto>:<bucket>` en el cron
(`BACKUP_REMOTE=r2:mallahub-backups /srv/mallahub/app/backup.sh …`).

## Recursos

`db` y `api` tienen un límite de 512 MB cada uno y `tunnel` de 128 MB. El servidor es compartido con otros proyectos; revisar `docker stats` después del lanzamiento.
