#!/bin/sh
# Puts the version in couched:production, and what is in .env.production, to
# work without a moment in which nothing answers. scripts/update.sh does it for
# a new version; after changing .env.production, do it yourself:
#   sh scripts/switch.sh
#
# A second copy, "next", starts beside the running one and takes over once it
# is healthy. Then the app itself is replaced, and "next" goes. Whichever stops
# first finishes the replies it is writing. If the new one doesn't start, the
# running one was never touched.
set -eu
cd "$(dirname "$0")/.."

couched() { docker compose -f compose.production.yaml --env-file .env.production --profile switch "$@" < /dev/null; }
state() { docker inspect --format "{{.State.$2}}" "$(couched ps --all -q "$1")" 2> /dev/null || true; }
is_healthy() { [ "$(state "$1" Status) $(state "$1" Health.Status)" = "running healthy" ]; }
healthy() {
  for _ in $(seq 120); do
    is_healthy "$1" && return 0
    [ "$(state "$1" Status)" != exited ] || break
    sleep 1
  done
  couched logs --tail 30 "$1" | sed -E 's/setup=[A-Za-z0-9_-]+/setup=.../' >&2
  return 1
}
gone() { couched rm --stop --force "$1" > /dev/null; }

# One switch at a time. update.sh has the lock already.
if [ -z "${COUCHED_LOCKED:-}" ]; then
  exec 9> .update-lock
  flock 9
fi

# When "next" already answers for an app that didn't start, it's all there is: leave it.
if is_healthy app || ! is_healthy next; then
  couched up -d --no-build --no-deps --force-recreate next
  if ! healthy next; then
    gone next
    exit 1
  fi
  # From here on "app" means both of them to the tunnel, and the one that stops says no.
  next=$(couched ps -q next)
  front=$(couched config --format json | sed -n 's/^ *"name": "\(.*_front\)".*/\1/p')
  docker network connect --alias app "$front" "$next"
fi

couched up -d --no-build --no-deps app
# Without it, "next" stays and answers.
healthy app
gone next
