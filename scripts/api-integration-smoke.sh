#!/bin/sh
set -eu

bin=${1:-/tmp/bloodprobe-api-smoke}
fixture_bin=${2:-/tmp/bloodprobe-fixture}
tmp=$(mktemp -d)
api_pid=
fixture_pid=
cleanup() {
  [ -z "$api_pid" ] || kill "$api_pid" 2>/dev/null || true
  [ -z "$fixture_pid" ] || kill "$fixture_pid" 2>/dev/null || true
  rm -rf "$tmp"
}
trap cleanup EXIT INT TERM

token='bloodprobe-local-test-token-0123456789abcdef'
cat > "$tmp/config.json" <<EOF
{"database_path":"$tmp/api.sqlite","port":18787,"access_token":"$token","allowed_hosts":["127.0.0.1:18787"],"allowed_origins":["http://127.0.0.1:3000"],"allowed_target_origins":["http://127.0.0.1:18088"],"allow_private_targets":true,"max_request_bytes":1048576,"max_page_size":25}
EOF
chmod 600 "$tmp/config.json"
cat > "$tmp/auth.curl" <<EOF
header = "Authorization: Bearer $token"
header = "Content-Type: application/json"
EOF
chmod 600 "$tmp/auth.curl"

"$fixture_bin" >"$tmp/fixture.log" 2>&1 &
fixture_pid=$!
"$bin" serve --config "$tmp/config.json" >"$tmp/server.log" 2>&1 &
api_pid=$!

ready=0
i=0
while [ "$i" -lt 40 ]; do
  if curl -fsS http://127.0.0.1:18787/api/v1/health -H 'Host: 127.0.0.1:18787' >"$tmp/health.json" 2>/dev/null; then ready=1; break; fi
  i=$((i + 1))
  sleep 0.25
done
[ "$ready" -eq 1 ] || { cat "$tmp/server.log" >&2; exit 1; }
grep -q '"status":"ok"' "$tmp/health.json"

status=$(curl -sS -o "$tmp/unauthorized.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects -H 'Host: 127.0.0.1:18787')
[ "$status" = 401 ]
status=$(curl -sS -o "$tmp/host.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/health -H 'Host: attacker.invalid')
[ "$status" = 400 ]
status=$(curl -sS -o "$tmp/origin.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects -H 'Host: 127.0.0.1:18787' -H 'Origin: http://attacker.invalid' --config "$tmp/auth.curl")
[ "$status" = 403 ]

status=$(curl -sS -o "$tmp/create.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -d '{"id":"api-project","name":"API project"}')
[ "$status" = 201 ] && grep -q 'api-project' "$tmp/create.json"
status=$(curl -sS -o "$tmp/get.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/api-project -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl")
[ "$status" = 200 ] && grep -q 'API project' "$tmp/get.json"

status=$(curl -sS -o "$tmp/blocked.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/api-project/snapshots -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -d '{"id":"nope","method":"GET","role":"candidate","url":"http://127.0.0.1:9/"}')
[ "$status" = 403 ]
status=$(curl -sS -o "$tmp/method.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/api-project/snapshots -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -d '{"id":"blocked-post","method":"POST","role":"candidate","url":"http://127.0.0.1:18088/fixtures/post","allow_modify":true}')
[ "$status" = 403 ]
cat > "$tmp/base-request.json" <<'EOF'
{"id":"api-base","method":"GET","role":"baseline","url":"http://127.0.0.1:18088/fixtures/json","headers":[{"name":"Authorization","value":"fixture-secret-value"}]}
EOF
status=$(curl -sS -o "$tmp/baseline.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/api-project/snapshots -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" --data-binary "@$tmp/base-request.json")
[ "$status" = 201 ] && grep -q 'api-base' "$tmp/baseline.json"
! grep -q 'fixture-secret-value' "$tmp/baseline.json"
status=$(curl -sS -o "$tmp/snapshot.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/snapshots/api-base -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl")
[ "$status" = 200 ] && grep -q '\[REDACTED\]' "$tmp/snapshot.json" && ! grep -q 'fixture-secret-value' "$tmp/snapshot.json"
status=$(curl -sS -o "$tmp/candidate.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/api-project/snapshots -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -d '{"id":"api-good","method":"GET","role":"candidate","url":"http://127.0.0.1:18088/fixtures/json"}')
[ "$status" = 201 ]
status=$(curl -sS -o "$tmp/pass.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/api-project/comparisons -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -d '{"run_id":"api-pass","baseline_id":"api-base","candidate_id":"api-good"}')
[ "$status" = 200 ] && grep -q '"verdict":"Pass"' "$tmp/pass.json"
status=$(curl -sS -o "$tmp/bad-candidate.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/api-project/snapshots -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -d '{"id":"api-bad","method":"GET","role":"candidate","url":"http://127.0.0.1:18088/fixtures/not-found"}')
[ "$status" = 201 ]
status=$(curl -sS -o "$tmp/fail.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/api-project/comparisons -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -d '{"run_id":"api-fail","baseline_id":"api-base","candidate_id":"api-bad"}')
[ "$status" = 200 ] && grep -q '"verdict":"Fail"' "$tmp/fail.json"
status=$(curl -sS -o "$tmp/report.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/reports/api-fail -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl")
[ "$status" = 200 ] && grep -q 'api-bad' "$tmp/report.json"
status=$(curl -sS -o "$tmp/history.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/api-project/history -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl")
[ "$status" = 200 ] && grep -q 'api-pass' "$tmp/history.json" && grep -q 'api-fail' "$tmp/history.json"
status=$(curl -sS -o "$tmp/history-page.json" -w '%{http_code}' 'http://127.0.0.1:18787/api/v1/projects/api-project/history?limit=1&offset=1' -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl")
[ "$status" = 200 ] && grep -q '"limit":1' "$tmp/history-page.json" && grep -q '"offset":1' "$tmp/history-page.json"
status=$(curl -sS -o "$tmp/bad-page.json" -w '%{http_code}' 'http://127.0.0.1:18787/api/v1/projects/api-project/history?limit=0' -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl")
[ "$status" = 400 ]
status=$(curl -sS -o "$tmp/invalid.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" -d '{bad json')
[ "$status" = 422 ]
status=$(curl -sS -o "$tmp/missing.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects/no-such-project -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl")
[ "$status" = 404 ]
dd if=/dev/zero of="$tmp/large.bin" bs=1048577 count=1 2>/dev/null
status=$(curl -sS -o "$tmp/large.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/projects -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" --data-binary "@$tmp/large.bin")
[ "$status" = 413 ]

kill -TERM "$api_pid"
wait "$api_pid"
api_pid=
"$bin" serve --config "$tmp/config.json" >"$tmp/restarted.log" 2>&1 &
api_pid=$!
i=0
while [ "$i" -lt 40 ]; do
  status=$(curl -sS -o "$tmp/reopen.json" -w '%{http_code}' http://127.0.0.1:18787/api/v1/reports/api-pass -H 'Host: 127.0.0.1:18787' --config "$tmp/auth.curl" 2>/dev/null || true)
  [ "$status" = 200 ] && break
  i=$((i + 1)); sleep 0.25
done
[ "$status" = 200 ] && grep -q 'api-base' "$tmp/reopen.json"
printf 'API process integration: PASS health/auth/Host/Origin/projects/snapshots/allowlist/pass+fail/report/history/invalid JSON/restart persistence\n'
