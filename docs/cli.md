# BloodProbe CLI

BloodProbe is distributed as one Blood executable. Build it in the pinned Docker toolchain:

```sh
docker compose run --rm --workdir /workspace/backend blood sh -lc 'blood build bloodprobe.main -o /workspace/bloodprobe'
```

The image mounts the workspace at `/workspace`, so the linux/amd64 binary is saved in the workspace. Run it through Docker on the macOS host:

```sh
docker compose run --rm --workdir /workspace blood /workspace/bloodprobe --help
```

The binary targets the Linux container, not macOS. For a name under `dist/`, create that directory first and build with `-o /workspace/dist/bloodprobe`.

## Commands

```text
bloodprobe --help
bloodprobe --version
bloodprobe [--db PATH] [--json] init
bloodprobe [--db PATH] [--json] project create --name NAME [--id ID]
bloodprobe [--db PATH] [--json] project list
bloodprobe [--db PATH] [--json] snapshot --project ID --id ID --url URL|--url-file PATH --role baseline|candidate [--method METHOD] [--headers-file PATH] [--body-file PATH] [--allow-modify]
bloodprobe [--db PATH] [--json] compare --project ID --baseline ID --candidate ID --run ID [--policy-file PATH] [--assertions-file PATH]
bloodprobe [--db PATH] [--json] report --run ID
bloodprobe [--db PATH] [--json] history --project ID [--limit N] [--offset N]
```

`--db` can appear before or after the command. If omitted, the CLI reads `BLOODPROBE_DB`; otherwise it uses `./bloodprobe.sqlite`. Commands initialize/check the schema before repository access. `project create` uses the name with spaces changed to hyphens as the ID unless `--id` is supplied. The CLI requires explicit project IDs on snapshot, compare, and history commands.

Human output is the default. `--json` emits one JSON value and newline on stdout. Human diagnostics go to stderr. In JSON mode, errors are a JSON object on stdout and stderr is kept empty so stdout remains machine-readable. Exit codes are stable: `0` for successful operations and Pass/PassWithWarnings, `1` for a Fail verdict, `2` for invalid commands/arguments/configuration, and `3` for operational errors or Inconclusive verdicts. `compare` and `report` return the stored/evaluated verdict's exit code. A failed HTTP transport captured by `snapshot` is stored as a typed snapshot and the command exits `3`. HTTP 4xx/5xx are normal HTTP responses; `snapshot` saves them and exits `0`, while a later regression comparison decides its verdict.

## Capturing requests safely

The URL must be explicit. `--url` rejects URLs containing a query string, so query values are not exposed in the process argument list. Put query-bearing URLs in a protected `--url-file`; add one `--sensitive-query NAME` per sensitive query parameter so snapshot redaction applies before persistence. URL userinfo (`user:password@host`) is rejected; use `--headers-file` for credentials.

Request headers are read from a JSON file, not from command-line header values. The file shape preserves repeated headers:

```json
{
  "headers": [
    { "name": "Accept", "value": "application/json" },
    { "name": "Authorization", "value": "Bearer ..." }
  ]
}
```

Keep credential files outside source control and restrict them to the current user (for example, `chmod 600 headers.json`). Authorization, cookie, API-key, and configured sensitive headers are redacted before snapshot storage. Request body content is read from `--body-file`; do not pass a secret body as a command-line value. Add `--sensitive-json-field NAME` for each credential-bearing JSON field. Redaction is rule-based and cannot discover unknown secret names or secrets embedded in arbitrary text.

POST, PUT, PATCH, and DELETE require `--allow-modify` on that individual snapshot command. The CLI issues one request and never retries or replays it. The HTTP client does not follow redirects automatically.

## Comparison configuration

`--policy-file` contains the JSON encoding of `bloodprobe.regression.RegressionPolicy`. Its `version` must be non-empty. Policy category rules use last-matching-rule precedence. Example overriding removed JSON fields to Warning without declaring a contract break:

```json
{
  "version": "catalog-policy-v1",
  "rules": [
    { "category": "JsonFieldRemoved", "severity": "Warning", "breaks_contract": false }
  ]
}
```

`--assertions-file` contains a JSON array encoded as `AssertionRule` values. Supported rules are expected status, JSON Pointer existence, JSON value equality, JSON type, required header, header value equality, and an explicit duration budget. Example:

```json
[
  { "ExpectedStatus": { "status": 200 } },
  { "JsonPathExists": { "path": "/data/id" } },
  { "JsonTypeIs": { "path": "/data/id", "expected_type": "String" } },
  { "RequiredHeader": { "name": "content-type" } },
  { "DurationBudget": { "max_ms": 1500 } }
]
```

Keep these JSON files free of secret expected values where possible. Assertion and policy parse errors return exit `2`. The CLI passes decoded values directly to the regression evaluator and persists its safe report.

## Docker networking

The CLI runs inside the `blood` container. `127.0.0.1` and `localhost` refer to that container, so they reach the bundled fixture when it runs in the same container. On Docker Desktop for macOS, use `host.docker.internal` in the supplied endpoint URL to reach a test server listening on the Mac host. On a Linux Docker Engine, add `extra_hosts: ["host.docker.internal:host-gateway"]` to the Compose service before using that hostname. The CLI allows explicitly supplied private/local HTTP endpoints for local testing; do not point it at a service you do not intend to exercise. This does not disable or bypass TLS verification.

## Examples

```sh
docker compose run --rm --workdir /workspace/backend blood sh -lc 'blood build bloodprobe.main -o /workspace/bloodprobe'
docker compose run --rm --workdir /workspace blood /workspace/bloodprobe --db /workspace/local.sqlite init
docker compose run --rm --workdir /workspace blood /workspace/bloodprobe --db /workspace/local.sqlite project create --id catalog --name catalog
docker compose run --rm --workdir /workspace blood /workspace/bloodprobe --db /workspace/local.sqlite snapshot --project catalog --id base-1 --url http://host.docker.internal:8080/health --role baseline
docker compose run --rm --workdir /workspace blood /workspace/bloodprobe --db /workspace/local.sqlite snapshot --project catalog --id candidate-1 --url http://host.docker.internal:8080/health --role candidate
docker compose run --rm --workdir /workspace blood /workspace/bloodprobe --db /workspace/local.sqlite --json compare --project catalog --baseline base-1 --candidate candidate-1 --run run-1 --assertions-file /workspace/assertions.json
docker compose run --rm --workdir /workspace blood /workspace/bloodprobe --db /workspace/local.sqlite report --run run-1
docker compose run --rm --workdir /workspace blood /workspace/bloodprobe --db /workspace/local.sqlite history --project catalog --limit 50
```
