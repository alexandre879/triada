#!/usr/bin/env bash
# Back up the database and the uploaded product photos:   bash deploy/backup.sh
# Files go to $BACKUP_DIR (default ~/triada-backups); the last 14 days are kept.
# Copy them off the server regularly (another computer, Google Drive, S3…).
#
# Restore the database:  gunzip -c db-DATE.sql.gz | docker compose exec -T db psql -U triada triada
set -euo pipefail
cd "$(dirname "$0")/.."
BACKUP_DIR=${BACKUP_DIR:-$HOME/triada-backups}
KEEP_DAYS=${KEEP_DAYS:-14}
stamp=$(date +%Y-%m-%d_%H%M)
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

docker compose --env-file .env.production exec -T db pg_dump -U triada --clean --if-exists triada | gzip >"$BACKUP_DIR/db-$stamp.sql.gz"
docker compose --env-file .env.production exec -T web tar czf - -C /app/backend media >"$BACKUP_DIR/media-$stamp.tgz"

find "$BACKUP_DIR" -name 'db-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -name 'media-*.tgz' -mtime +"$KEEP_DAYS" -delete
echo "✓ backup $stamp: $(du -h "$BACKUP_DIR/db-$stamp.sql.gz" | cut -f1) database, $(du -h "$BACKUP_DIR/media-$stamp.tgz" | cut -f1) photos → $BACKUP_DIR"
