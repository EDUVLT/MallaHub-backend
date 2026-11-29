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
   Para moderadores, el mismo comando con `moderator`.
8. **Backups**: `chmod +x backup.sh` y agrégalo al cron de root (ver la cabecera del script). Configurar la copia externa (R2/B2) antes del lanzamiento.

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

## Recursos

`db` y `api` tienen un límite de 512 MB cada uno y `tunnel` de 128 MB. El servidor es compartido con otros proyectos; revisar `docker stats` después del lanzamiento.
