#!/usr/bin/env bash
# PostgreSQL backup with a dated file name.
#   DATABASE_URL=postgresql://... ./scripts/backup-db.sh [output-dir]
# Uses DIRECT_URL when set (pg_dump needs a direct/session connection, not the
# transaction pooler). Writes a compressed custom-format dump and keeps the
# newest $KEEP_DAYS days (default 30). Restore steps: docs/BACKUP_RESTORE.md.
set -euo pipefail

URL="${DIRECT_URL:-${DATABASE_URL:-}}"
if [[ -z "$URL" ]]; then
  echo "DIRECT_URL эсвэл DATABASE_URL тохируулна уу." >&2
  exit 1
fi
command -v pg_dump >/dev/null || { echo "pg_dump олдсонгүй (PostgreSQL client суулгана уу)." >&2; exit 1; }

OUT_DIR="${1:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-30}"
mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
FILE="$OUT_DIR/bbdental-$STAMP.dump"

# --no-owner/--no-acl keep the dump portable between providers.
pg_dump --format=custom --compress=9 --no-owner --no-acl --file="$FILE" "$URL"
pg_restore --list "$FILE" >/dev/null   # verify the archive is readable
echo "Backup: $FILE ($(du -h "$FILE" | cut -f1))"

find "$OUT_DIR" -name 'bbdental-*.dump' -type f -mtime +"$KEEP_DAYS" -print -delete
