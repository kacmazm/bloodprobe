#!/bin/sh
set -eu
bin=${1:-/tmp/bloodprobe-network-settings}
tmp=$(mktemp -d)
api_pid=
cleanup() { [ -z "$api_pid" ] || kill "$api_pid" 2>/dev/null || true; rm -rf "$tmp"; }
trap cleanup EXIT INT TERM
token='bloodprobe-network-test-token-0123456789abcdef'
cat > "$tmp/config.json" <<EOF
{"database_path":"$tmp/api.sqlite","port":18787,"access_token":"$token","allowed_hosts":["127.0.0.1:18787"],"allowed_origins":["http://127.0.0.1:18787"],"allowed_target_origins":["http://127.0.0.1:18088"],"allow_private_targets":true,"allow_external_targets":true,"max_request_bytes":1048576,"max_page_size":25}
EOF
chmod 600 "$tmp/config.json"
cat > "$tmp/auth.curl" <<EOF
header = "Authorization: Bearer $token"
header = "Content-Type: application/json"
EOF
chmod 600 "$tmp/auth.curl"
"$bin" serve --config "$tmp/config.json" >"$tmp/server.log" 2>&1 & api_pid=$!
ready=0; i=0
while [ "$i" -lt 40 ]; do
  if curl -fsS http://127.0.0.1:18787/api/v1/health -H 'Host: 127.0.0.1:18787' >"$tmp/health.json" 2>/dev/null; then ready=1; break; fi
  i=$((i + 1)); sleep 0.25
done
[ "$ready" -eq 1 ] || { cat "$tmp/server.log" >&2; exit 1; }
status=$(curl -sS -o "$tmp/unauth.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/settings/network -H 'Host: 127.0.0.1:18787')
[ "$status" = 401 ]
status=$(curl -sS -o "$tmp/defaults.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/settings/network -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl")
[ "$status" = 200 ] && grep -q '"external_api_access_enabled":false' "$tmp/defaults.json" && grep -q '"request_timeout_ms":10000' "$tmp/defaults.json"
status=$(curl -sS -o "$tmp/invalid.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/settings/network -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -X PUT -d '{"local_api_access_enabled":true,"external_api_access_enabled":true,"authorized_origins":["https://user@dummyjson.com"],"request_timeout_ms":10000,"max_response_bytes":8388608}')
[ "$status" = 422 ]
status=$(curl -sS -o "$tmp/private.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/settings/network -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -X PUT -d '{"local_api_access_enabled":true,"external_api_access_enabled":true,"authorized_origins":["https://127.0.0.1"],"request_timeout_ms":10000,"max_response_bytes":8388608}')
[ "$status" = 422 ]
status=$(curl -sS -o "$tmp/accepted.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/settings/network -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -X PUT -d '{"local_api_access_enabled":true,"external_api_access_enabled":true,"state_changing_requests_enabled":false,"authorized_origins":["http://127.0.0.1:18088","https://dummyjson.com"],"request_timeout_ms":15000,"max_response_bytes":4194304}')
[ "$status" = 200 ] && grep -q '"external_access_permitted":true' "$tmp/accepted.json" && grep -q 'https://dummyjson.com' "$tmp/accepted.json"
status=$(curl -sS -o "$tmp/disabled.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/settings/network -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -X PUT -d '{"local_api_access_enabled":true,"external_api_access_enabled":false,"state_changing_requests_enabled":false,"authorized_origins":["http://127.0.0.1:18088","https://jsonplaceholder.typicode.com"],"request_timeout_ms":15000,"max_response_bytes":4194304}')
[ "$status" = 200 ]
status=$(curl -sS -o "$tmp/external-disabled.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/network-project/snapshots -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -d '{"id":"external-disabled","method":"GET","role":"candidate","url":"https://jsonplaceholder.typicode.com/posts/1"}')
[ "$status" = 403 ] && grep -q 'external API access is disabled in network settings' "$tmp/external-disabled.json"
status=$(curl -sS -o "$tmp/jsonplaceholder-enabled.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/settings/network -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -X PUT -d '{"local_api_access_enabled":true,"external_api_access_enabled":true,"state_changing_requests_enabled":false,"authorized_origins":["http://127.0.0.1:18088","https://jsonplaceholder.typicode.com"],"request_timeout_ms":15000,"max_response_bytes":4194304}')
[ "$status" = 200 ] && grep -q 'https://jsonplaceholder.typicode.com' "$tmp/jsonplaceholder-enabled.json"
status=$(curl -sS -o "$tmp/state.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/settings/network -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -X PUT -d '{"local_api_access_enabled":true,"external_api_access_enabled":true,"state_changing_requests_enabled":true,"authorized_origins":["http://127.0.0.1:18088","https://dummyjson.com"],"request_timeout_ms":15000,"max_response_bytes":4194304}')
[ "$status" = 403 ]
status=$(curl -sS -o "$tmp/post.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/network-project/snapshots -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -d '{"id":"no-post","method":"POST","role":"candidate","url":"https://dummyjson.com/products/1","allow_modify":true}')
[ "$status" = 403 ]
kill -TERM "$api_pid"; wait "$api_pid"; api_pid=
"$bin" serve --config "$tmp/config.json" >"$tmp/restarted.log" 2>&1 & api_pid=$!
i=0
while [ "$i" -lt 40 ]; do
  status=$(curl -sS -o "$tmp/reopened.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/settings/network -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" 2>/dev/null || true)
  [ "$status" = 200 ] && break
  i=$((i + 1)); sleep 0.25
done
[ "$status" = 200 ] && grep -q '"request_timeout_ms":15000' "$tmp/reopened.json" && grep -q 'https://jsonplaceholder.typicode.com' "$tmp/reopened.json" && grep -q '"external_api_access_enabled":true' "$tmp/reopened.json"
printf 'Network settings integration: PASS auth/operator caps/default-off/origin validation/mutation controls/restart persistence\n'
