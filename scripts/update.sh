#!/bin/sh
# Fetches the newest version that passed every check on GitHub and switches to
# it. If that one doesn't start, the one before comes back. Every two minutes,
# from the server's own crontab:
#   */2 * * * * cd /srv/couched && sh scripts/update.sh >> backups/updates 2>&1
# Says nothing when there is nothing new.
set -eu
cd "$(dirname "$0")/.."
umask 077
exec 9> .update-lock
flock -n 9 || exit 0

release=${COUCHED_RELEASE:-ghcr.io/couched/couched:live}
couched() { docker compose -f compose.production.yaml --env-file .env.production "$@" < /dev/null; }
image() { docker image inspect --format '{{.Id}}' "$1" 2> /dev/null || true; }
say() { echo "$(date -u) $*"; }
starts() {
  couched up -d --no-build --no-deps app || return 1
  for _ in $(seq 60); do
    [ "$(docker inspect --format '{{.State.Health.Status}}' "$(couched ps -q app)")" = healthy ] && return 0
    sleep 2
  done
  return 1
}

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
if couched run --rm --no-deps migrate && starts; then
  rm -f .update-failed
  docker image prune --force > /dev/null
  say "It's live."
  exit 0
fi

echo "$new" > .update-failed
couched logs --tail 30 app >&2 || true
docker tag couched:previous couched:production
if starts; then say "It didn't start. The one before is back."; else say "It didn't start, and neither did the one before." >&2; fi
exit 1
