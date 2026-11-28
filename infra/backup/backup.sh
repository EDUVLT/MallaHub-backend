#!/usr/bin/env bash
# Copia de seguridad diaria de MallaHub: base de datos + archivos subidos.
# Cron sugerido (root):  15 4 * * *  /srv/mallahub/app/infra/backup/backup.sh >> /var/log/mallahub-backup.log 2>&1
set -euo pipefail

APP_DIR="${APP_DIR:-/srv/mallahub/app}"
STORAGE_DIR="${STORAGE_DIR:-/srv/mallahub/storage}"
BACKUP_DIR="${BACKUP_DIR:-/srv/mallahub/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$BACKUP_DIR"

docker compose -f "$APP_DIR/docker-compose.prod.yml" --project-directory "$APP_DIR" \
  exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' \
  > "$BACKUP_DIR/db-$STAMP.dump"

tar -C "$(dirname "$STORAGE_DIR")" -czf "$BACKUP_DIR/storage-$STAMP.tar.gz" "$(basename "$STORAGE_DIR")"

find "$BACKUP_DIR" -type f -mtime +"$KEEP_DAYS" -delete

echo "[$STAMP] backup OK"

# PENDIENTE: copiar $BACKUP_DIR fuera del servidor (restic o rclone hacia Cloudflare R2 / Backblaze B2).
# Un backup en el mismo disco no protege si se pierde el servidor.
