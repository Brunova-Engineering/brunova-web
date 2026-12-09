#!/bin/sh
# Run only as part of an explicitly authorized VPS deployment. Default is read-only.
set -eu
mode="${1:---check}"
redis_container="${PRESENCE_REDIS_CONTAINER:-sightbridge-agent-redis-1}"
network="${PRESENCE_REDIS_NETWORK:-brunova-presence-memory}"
case "$mode" in --check|--apply) ;; *) echo 'Use --check or --apply' >&2; exit 2;; esac
docker inspect "$redis_container" >/dev/null
if [ "$mode" = '--check' ]; then
  docker network inspect "$network" >/dev/null
  echo 'Presence memory network exists. Redis remains private; application uses database 15 and its own prefix.'
  exit 0
fi
docker network inspect "$network" >/dev/null 2>&1 || docker network create --internal "$network" >/dev/null
if ! docker network inspect "$network" --format '{{range .Containers}}{{println .Name}}{{end}}' | grep -Fx "$redis_container" >/dev/null; then
  docker network connect --alias presence-memory "$network" "$redis_container"
fi
echo 'Private Presence memory network prepared; existing Redis data and persistence settings are unchanged.'
