# BloodProbe REST API v1

BloodProbe exposes its existing Blood application and persistence engines through the `bloodprobe serve` command. The server runs in the existing executable and does not launch CLI subprocesses for requests.

## Start the server

Create a private JSON config file and set its permissions to `0600`. Use a randomly generated access token of at least 32 characters. The token is read from this file and is never accepted as a command-line argument, URL value, or log field.

```json
{
  "database_path": "./bloodprobe.sqlite",
  "port": 8787,
  "bind_any": false,
  "static_root": "./frontend/dist",
  "access_token": "replace-with-a-random-token-of-at-least-32-characters",
  "allowed_hosts": ["127.0.0.1:8787"],
  "allowed_origins": ["http://127.0.0.1:3000"],
  "allowed_target_origins": ["http://127.0.0.1:18088"],
  "allow_state_changes": false,
  "allow_private_targets": true,
  "max_request_bytes": 1048576,
  "max_page_size": 100,
  "sensitive_query_parameters": ["token", "api_key"],
  "sensitive_json_fields": ["password", "secret"],
  "sensitive_headers": []
}
```

```sh
chmod 600 bloodprobe-api.json
bloodprobe serve --config ./bloodprobe-api.json
```

The server binds to `127.0.0.1` by default. The default port is 8787. The configured port must be unused. `bind_any` is an explicit deployment option for container port publishing; when enabled, publish the container port only on host loopback (`127.0.0.1:8787:8787`). The access token is sent in `Authorization: Bearer <token>` for all routes except health. `Host` must exactly match an entry in `allowed_hosts`; an included `Origin` must exactly match `allowed_origins`. Wildcards are rejected and no CORS headers are emitted.

When `static_root` is set to a trusted directory, the Blood server serves `index.html` and files beneath that root using the official static-file API. The frontend can therefore be built as static assets with Node.js and served in production without a Node runtime. Requests under `/api/` remain API routes and are never treated as static files.

For Docker deployments that need a published port, set `bind_any` to `true` and publish only to the host loopback address, for example `127.0.0.1:8787:8787`. The host mapping must not be `8787:8787` or `0.0.0.0:8787:8787`.

`allowed_target_origins` is an exact operator allowlist. Local HTTP origins must use canonical private IPv4 literals, such as `http://127.0.0.1:18088`. External origins must use HTTPS; DNS answers are checked and the validated addresses are pinned to the request dial. User-info, paths, query strings, fragments, wildcards, and ambiguous host forms are rejected. Private, loopback, link-local, and reserved DNS destinations are rejected for external requests. The pinned HTTP client currently supports IPv4 dialing only. Redirects are not followed. State-changing target methods (`POST`, `PUT`, `PATCH`, `DELETE`) require operator permission, the saved setting, and the per-capture opt-in.

## Endpoints

All paths are under `/api/v1`. JSON request bodies are limited by `max_request_bytes` at the HTTP route parser, with an upper configuration bound of 16 MiB. Pagination accepts `limit` and `offset`; limits must be between 1 and configured `max_page_size` (at most 500). Results use stable ordering.

| Method and path | Auth | Behavior |
| --- | --- | --- |
| `GET /health` | No | Returns API and health status after Host validation. |
| `GET /projects` | Yes | Lists projects in stable name and ID order. |
| `POST /projects` | Yes | Creates a project from `{ "id", "name" }`; returns 201 or 409. |
| `GET /projects/{id}` | Yes | Retrieves a project or returns 404. |
| `GET /projects/{id}/snapshots?limit=&offset=` | Yes | Returns a stable, paginated snapshot page. |
| `POST /projects/{id}/snapshots` | Yes | Captures and redacts a snapshot. Body includes `id`, `method`, `url`, `role` (`baseline` or `candidate`), optional `headers`, `body`, and `allow_modify`. |
| `GET /snapshots/{id}` | Yes | Retrieves the redacted persisted snapshot. |
| `POST /projects/{id}/comparisons` | Yes | Body includes `run_id`, `baseline_id`, `candidate_id`, optional regression `policy` and `assertions`, and optional `compare_options` (`ignored_paths`, `ignored_headers`, and comparison limits). Runs shared comparison/regression services and persists the report, including applied ignored header names. |
| `GET /projects/{id}/history?limit=&offset=` | Yes | Returns stable persisted run history. |
| `GET /reports/{id}` | Yes | Retrieves a persisted regression report. |
| `GET /settings/network` | Yes | Returns validated network settings and operator permission flags. |
| `PUT /settings/network` | Yes | Atomically updates network settings within server-operator limits. |

A completed comparison returns HTTP 200 even when its `verdict` is `Fail` or `Inconclusive`. The verdict is in the JSON response; HTTP errors indicate that the API operation itself could not be completed. Validation errors use 400/422, missing records use 404, duplicate IDs use 409, unauthorized access uses 401/403, oversized bodies use 413, and database failures use a generic 500 response without internal paths or SQL details.

Example capture:

```http
POST /api/v1/projects/catalog/snapshots
Authorization: Bearer <token>
Content-Type: application/json

{"id":"catalog-base","method":"GET","url":"http://127.0.0.1:18088/catalog","role":"baseline"}
```

Example comparison options. Omitting `compare_options` uses the documented comparison defaults, including no ignored headers:

```json
{
  "run_id": "catalog-compare-01",
  "baseline_id": "catalog-base",
  "candidate_id": "catalog-candidate-01",
  "assertions": [],
  "compare_options": {
    "ignored_headers": ["date", "age", "cf-ray", "report-to"]
  }
}
```

## Security and limits

- Host and Origin checks apply before route work; no wildcard CORS is enabled.
- The bearer token is kept in a permission-restricted config file and is not included in URL, response, or logs.
- Request headers are passed through snapshot redaction before serialization and persistence. Configure sensitive query and JSON field names for additional redaction. Arbitrary unknown secrets cannot be detected automatically.
- Outbound execution requires an exact origin saved in Network & Security settings and within server-operator permissions. Settings persist in SQLite; each capture reads them, so updates apply without a server restart.
- External targets require HTTPS, the operator's `allow_external_targets` permission, the saved external-access toggle, and an exact authorized origin. Only GET and HEAD are supported. The pinned Blood 0.0.23 `SafeHostLookup` rejects private/reserved DNS answers before passing the same resolved address list to the dialer. Redirects are not followed. Blood's pre-alpha TLS implementation has not been independently audited; IPv6 dialing is unsupported by the pinned client.
- Capture authorization errors distinguish a disabled saved external-access setting, a disabled operator permission, and an origin absent from the saved allowlist. HTTPS origins normalize the implicit port and explicit `:443` to the same origin.
- Local HTTP targets require an explicitly authorized canonical private IPv4 origin, the saved local-access toggle, and operator permission.
- State-changing capture requires operator permission, the saved setting, and the per-request `allow_modify` opt-in.
- Timeout and response-size settings are bounded server-side; oversized bodies are rejected rather than truncated.
- The server binds loopback and handles SIGTERM through the official Blood HTTP server's graceful drain path. Drain time is 5 seconds.
- All database paths are server-configured. No endpoint accepts a filesystem path.
- Keep the config file and database in a user-controlled local directory. This API is intended for a local dashboard connection.

## Docker networking

The development Compose service does not expose a host port by default. For a persistent server, run the compiled process with a loopback bind in the container and publish a host-loopback port only. A host-local API target is reachable from a container through the Docker host gateway address when explicitly allowlisted; `127.0.0.1` inside a container refers to that container itself. This deployment detail does not change the API server's default bind policy.
