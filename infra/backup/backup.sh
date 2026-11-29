#!/usr/bin/env bash
# Copia de seguridad diaria de MallaHub: base de datos + archivos subidos.
# Cron (root):  15 4 * * *  /srv/mallahub/app/backup.sh >> /var/log/mallahub-backup.log 2>&1
#
# /api/health/ops lee esta carpeta (montada de solo lectura en la API): si el último
# db-*.dump tiene más de 26 horas o está vacío, el monitoreo abre un aviso en GitHub.
set -euo pipefail

APP_DIR="${APP_DIR:-/srv/mallahub/app}"
STORAGE_DIR="${STORAGE_DIR:-/srv/mallahub/storage}"
BACKUP_DIR="${BACKUP_DIR:-/srv/mallahub/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
# Copia fuera del servidor (opcional): un remoto de rclone, p. ej. "r2:mallahub-backups".
REMOTE="${BACKUP_REMOTE:-}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
compose() { docker compose -f "$APP_DIR/docker-compose.prod.yml" --project-directory "$APP_DIR" "$@"; }

# Los archivos solo los lee root (tienen datos de todos los usuarios). La carpeta sí se puede
# listar: la API (usuario node) solo mira nombres, fechas y tamaños para /api/health/ops.
umask 077
mkdir -p "$BACKUP_DIR"
chmod 755 "$BACKUP_DIR"
DUMP="$BACKUP_DIR/db-$STAMP.dump"

# Se escribe a un temporal y se renombra al final: un dump a medias nunca parece válido.
compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "$DUMP.part"
# El dump debe poder leerse (lista su contenido sin restaurarlo).
compose exec -T db pg_restore --list < "$DUMP.part" > /dev/null
mv "$DUMP.part" "$DUMP"

tar -C "$(dirname "$STORAGE_DIR")" -czf "$BACKUP_DIR/storage-$STAMP.tar.gz" "$(basename "$STORAGE_DIR")"

find "$BACKUP_DIR" -type f -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -type f -name '*.part' -delete

if [ -n "$REMOTE" ]; then
  rclone copy "$BACKUP_DIR" "$REMOTE" --max-age 48h
  echo "[$STAMP] copiado a $REMOTE"
fi

echo "[$STAMP] backup OK ($(du -h "$DUMP" | cut -f1) base de datos)"
