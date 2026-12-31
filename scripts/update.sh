#!/bin/sh
# Fetches the newest version that passed every check on GitHub and switches to
# it, with no moment in which nothing answers (scripts/switch.sh). If that one
# doesn't start, the one before goes on. Every minute, from the server's own crontab:
#   * * * * * cd /srv/couched && sh scripts/update.sh >> backups/updates 2>&1
# Says nothing when there is nothing new.
set -eu
cd "$(dirname "$0")/.."
umask 077
exec 9> .update-lock
flock -n 9 || exit 0
export COUCHED_LOCKED=1

release=${COUCHED_RELEASE:-ghcr.io/couched/couched:live}
couched() { docker compose -f compose.production.yaml --env-file .env.production "$@" < /dev/null; }
image() { docker image inspect --format '{{.Id}}' "$1" 2> /dev/null || true; }
say() { echo "$(date -u) $*"; }

docker pull --quiet "$release" > /dev/null
new=$(image "$release")
[ "$new" != "$(image couched:production)" ] || exit 0
# One that didn't start isn't tried again.
[ "$new" != "$(cat .update-failed 2> /dev/null)" ] || exit 0

say "A new version: $new"
sh scripts/backup.sh
docker tag couched:production couched:previous
docker tag "$release" couched:production
# The database first, while the old version still answers.
if couched run --rm --no-deps migrate && sh scripts/switch.sh; then
  rm -f .update-failed
  docker image prune --force > /dev/null
  say "It's live."
  exit 0
fi

echo "$new" > .update-failed
docker tag couched:previous couched:production
if sh scripts/switch.sh; then say "It didn't start. The one before goes on."; else say "It didn't start, and neither did the one before." >&2; fi
exit 1
