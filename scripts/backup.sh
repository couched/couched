#!/bin/sh
# Copies the whole database into backups/, checks that the copy can be read, and
# deletes copies older than two weeks. Every night, from the server's own crontab:
#   15 3 * * * cd /srv/couched && sh scripts/backup.sh >> backups/log 2>&1
# To put one back, see "Back up" in docs/running-it-for-others.md.
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
db() { docker compose -f compose.production.yaml --env-file .env.production exec -T db "$@"; }

copy="backups/couched-$(date -u +%Y-%m-%d-%H%M).dump"
trap 'rm -f "$copy.part"' EXIT
db pg_dump -U couched -d couched --format=custom > "$copy.part"
db pg_restore --list < "$copy.part" | grep -q 'TABLE DATA public turns' || {
  echo "$(date -u) The copy can't be read. Nothing was kept." >&2
  exit 1
}
mv "$copy.part" "$copy"
find backups -name 'couched-*.dump' -mtime +14 -delete
echo "$(date -u) $copy $(du -h "$copy" | cut -f1)"
