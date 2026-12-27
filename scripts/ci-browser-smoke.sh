#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
chrome=${1:?pass the Chromium executable path}
tmp=$(mktemp -d)
fixture_pid=
server_pid=
token=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
cleanup() {
  [ -z "$server_pid" ] || kill "$server_pid" 2>/dev/null || true
  [ -z "$fixture_pid" ] || kill "$fixture_pid" 2>/dev/null || true
  [ -z "$server_pid" ] || wait "$server_pid" 2>/dev/null || true
  [ -z "$fixture_pid" ] || wait "$fixture_pid" 2>/dev/null || true
  rm -rf "$tmp"
}
trap cleanup EXIT INT TERM

cat > "$tmp/server.json" <<EOF
{
  "database_path": "$tmp/bloodprobe.sqlite",
  "port": 8787,
  "access_token": "$token",
  "static_root": "$root/frontend/dist",
  "allowed_hosts": ["127.0.0.1:8787"],
  "allowed_origins": ["http://127.0.0.1:8787"],
  "allowed_target_origins": ["http://127.0.0.1:18088", "https://dummyjson.com"],
  "allow_private_targets": true,
  "allow_external_targets": true,
  "max_request_bytes": 1048576,
  "max_page_size": 100
}
EOF
chmod 600 "$tmp/server.json"
"$root/dist/bloodprobe-fixture" >"$tmp/fixture.log" 2>&1 & fixture_pid=$!
"$root/dist/bloodprobe" serve --config "$tmp/server.json" >"$tmp/server.log" 2>&1 & server_pid=$!
ready=0
i=0
while [ "$i" -lt 40 ]; do
  if curl -fsS http://127.0.0.1:8787/api/v1/health -H 'Host: 127.0.0.1:8787' >/dev/null 2>&1; then ready=1; break; fi
  i=$((i + 1))
  sleep 0.25
done
if [ "$ready" -ne 1 ]; then
  cat "$tmp/server.log" >&2
  cat "$tmp/fixture.log" >&2
  exit 1
fi
cd "$root/frontend"
BLOODPROBE_TEST_TOKEN=$token CHROME_PATH=$chrome npm run browser:smoke
