#!/bin/sh
# Foreground local preview plus its private connections. No login/startup service.
set -eu
cd "$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
if [ "${1:-}" = '--check' ]; then
  curl --fail --silent --show-error 'http://localhost:3000/api/presence-assistant/memory?section=Rumbo&channel=LinkedIn' -o /dev/null
  curl --fail --silent --show-error 'http://localhost:3000/api/presence/v1/radar' -o /dev/null
  echo 'Rumbo memory and Radar backend are reachable through localhost.'
  exit 0
fi
if [ -n "$(lsof -nP -iTCP:3000 -sTCP:LISTEN 2>/dev/null)" ]; then
  echo 'Localhost:3000 is already running; use --check. Existing processes were preserved.' >&2
  exit 1
fi
node_dir="${PRESENCE_NODE_BIN_DIR:-$HOME/.nvm/versions/node/v24.20.0/bin}"
if [ -x "$node_dir/node" ]; then PATH="$node_dir:$PATH"; export PATH; fi
[ "$(node -p 'process.versions.node.split(".")[0]')" = 24 ] || { echo 'Use Node 24 for this project.' >&2; exit 1; }
tunnel_pid=''; server_pid=''
cleanup() {
  trap - EXIT INT TERM
  if [ -n "$server_pid" ]; then kill "$server_pid" 2>/dev/null || true; wait "$server_pid" 2>/dev/null || true; fi
  if [ -n "$tunnel_pid" ]; then kill "$tunnel_pid" 2>/dev/null || true; wait "$tunnel_pid" 2>/dev/null || true; fi
}
trap cleanup EXIT INT TERM
radar=$(lsof -nP -iTCP:19025 -sTCP:LISTEN 2>/dev/null || true)
memory=$(lsof -nP -iTCP:16380 -sTCP:LISTEN 2>/dev/null || true)
if [ -z "$radar" ] && [ -z "$memory" ]; then
  ssh -N -i "$HOME/.ssh/brunova_presence_signal_ed25519" \
    -o IdentitiesOnly=yes -o BatchMode=yes -o ExitOnForwardFailure=yes \
    -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
    -L 127.0.0.1:19025:127.0.0.1:3020 \
    -L 127.0.0.1:16380:172.22.0.2:6379 root@74.208.190.155 &
  tunnel_pid=$!
  tries=0
  until lsof -nP -iTCP:19025 -sTCP:LISTEN >/dev/null 2>&1 && lsof -nP -iTCP:16380 -sTCP:LISTEN >/dev/null 2>&1; do
    kill -0 "$tunnel_pid" 2>/dev/null || { echo 'Private connection could not start.' >&2; exit 1; }
    tries=$((tries+1)); [ "$tries" -lt 30 ] || { echo 'Private connection did not become ready.' >&2; exit 1; }
    sleep 1
  done
elif [ -z "$radar" ] || [ -z "$memory" ]; then
  echo 'Only one private connection exists. Existing connections were preserved; inspect them before retrying.' >&2
  exit 1
fi
PRESENCE_LOCAL_PREVIEW=1 node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3000 &
server_pid=$!
wait "$server_pid"
