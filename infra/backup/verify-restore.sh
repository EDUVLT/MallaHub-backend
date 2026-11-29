#!/usr/bin/env bash
# Comprueba que el último backup se puede restaurar: lo carga en un PostgreSQL temporal
# (sin red ni puertos), cuenta filas de las tablas principales y lo borra.
# No toca la base de datos de producción. Hacerlo al menos una vez al mes.
#
#   /srv/mallahub/app/verify-restore.sh            # último dump
#   /srv/mallahub/app/verify-restore.sh db-XXX.dump
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/srv/mallahub/backups}"
DUMP="${1:-$(ls -1t "$BACKUP_DIR"/db-*.dump | head -1)}"
[ -f "$DUMP" ] || DUMP="$BACKUP_DIR/$DUMP"
NAME="mallahub-restore-test-$$"

cleanup() { docker rm -f "$NAME" > /dev/null 2>&1 || true; }
trap cleanup EXIT

echo "Restaurando $(basename "$DUMP") en un contenedor temporal…"
docker run -d --name "$NAME" --network none -e POSTGRES_PASSWORD=restore -e POSTGRES_DB=restore \
  postgres:17-alpine > /dev/null
for _ in $(seq 1 30); do
  docker exec "$NAME" pg_isready -U postgres -d restore > /dev/null 2>&1 && break
  sleep 1
done
docker exec -i "$NAME" pg_restore -U postgres -d restore --no-owner --exit-on-error < "$DUMP"

docker exec "$NAME" psql -U postgres -d restore -At -F ' ' -c "
  SELECT 'usuarios', count(*) FROM \"user\"
  UNION ALL SELECT 'mallas', count(*) FROM curriculum
  UNION ALL SELECT 'recursos', count(*) FROM resource
  UNION ALL SELECT 'planes', count(*) FROM study_plan
  UNION ALL SELECT 'migraciones', count(*) FROM _prisma_migrations"
echo "Restauración OK."
