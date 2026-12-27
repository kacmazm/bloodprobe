# Development and verification

## Toolchains

- Blood backend and CLI: `0.0.23`, pinned in `workspace.blood`; the compiler archive is checksum-verified in `Dockerfile`.
- Backend build: Ubuntu 24.04, `linux/amd64`, through Docker Compose. Compiler and package data use the persistent `blood-cache` volume.
- Frontend: React 19 and strict TypeScript, with exact package versions in `frontend/package-lock.json`. Node.js is only for build and test tools.

Native macOS is not a verified Blood build target for this project. Use the pinned Docker toolchain for backend checks.

## Backend checks

```sh
docker compose build blood
docker compose run --rm --workdir /workspace/backend blood blood check
docker compose run --rm --workdir /workspace/backend blood blood lint
```

The full uncached suite requires the compiled executable and the local fixture:

```sh
docker compose run --rm --workdir /workspace/backend blood sh -lc '
  set -eu
  blood check
  blood lint
  blood build bloodprobe.main -o /workspace/.bloodprobe-test-server
  blood build bloodprobe.fixtures.main -o /workspace/.bloodprobe-test-fixture
  /workspace/.bloodprobe-test-fixture >/tmp/bloodprobe-fixture.log 2>&1 & fixture_pid=$!
  trap "kill $fixture_pid 2>/dev/null || true; wait $fixture_pid 2>/dev/null || true" EXIT
  sleep 1
  BLOODPROBE_TEST_BIN=/workspace/.bloodprobe-test-server BLOOD_NO_VERDICT_CACHE=1 blood test
  kill "$fixture_pid" 2>/dev/null || true
  wait "$fixture_pid" 2>/dev/null || true
  fixture_pid=
  /workspace/scripts/api-integration-smoke.sh /workspace/.bloodprobe-test-server /workspace/.bloodprobe-test-fixture
  /workspace/scripts/network-security-smoke.sh /workspace/.bloodprobe-test-server
'
```

## Frontend checks

```sh
cd frontend
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm audit --audit-level=moderate
```

The full browser smoke uses a real Blood server, local fixture, isolated database, temporary token, and Chromium. It exercises API authorization, project and snapshot capture, pass/fail comparisons, redaction, pagination, history, themes, and mobile layout. `npm run browser:volatile-headers` exercises saved manual PokéAPI snapshots and therefore requires that QA dataset to exist. `npm run browser:demo` tests only the static synthetic demo; it does not contact the API or external services.

To verify the GitHub Pages project prefix locally, build and run the demo smoke as follows:

```sh
BLOODPROBE_BASE_PATH=/bloodprobe/ BLOODPROBE_DEMO_PATH=/bloodprobe/demo/ npm run build
BLOODPROBE_BASE_PATH=/bloodprobe/ BLOODPROBE_DEMO_PATH=/bloodprobe/demo/ npm run browser:demo
```

## Recorded local evidence

The latest recorded local run had Blood check and lint pass and **95/95 uncached backend tests** pass. The final frontend typecheck and lint passed; Vitest reported **17/17 tests** passed. The Pages-prefix Chrome test passed direct navigation and refresh, all fixture verdict flows, volatile header filtering, assertions, history, theme changes, a 390 px viewport, and checks for no API or external-origin requests.

The release executable and static dashboard passed a clean Ubuntu 24.04 runtime check without Blood, Node.js, npm, or a SQLite server. `ldd` showed `libm`, `libc`, and the standard loader. See [engineering notes](engineering-notes.md) for artifact sizes, audit results, and resource observations. Local checks are evidence for the commands run; remote GitHub Actions results must be reported separately.

## Known limitations

- Linux x86-64 (amd64) on Ubuntu 24.04 is the only verified distribution target.
- Blood 0.0.23 is early software; no formal verification or independent product security audit is claimed.
- The snapshot body model stores UTF-8 text, not binary responses.
- Redaction is rule-based and cannot detect unknown secrets automatically.
- The pinned transport dials IPv4 only. See [Network settings](network-settings.md) and [Security](security.md).
