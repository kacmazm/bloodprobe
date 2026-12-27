# BloodProbe dashboard

The React 19 and strict TypeScript dashboard is built as static files by Vite. The existing Blood `bloodprobe serve` process can serve them from an operator-configured trusted `static_root`. Node.js is not required at runtime.

## Screens

- **Overview** shows the selected project, loaded snapshot and comparison counts, recent runs, and verdict distribution. Counts describe records currently loaded from the API.
- **Projects** lists, selects, and creates projects, with empty, loading, and error states.
- **Snapshots** pages saved baseline and candidate records and captures a request through the server. Target origins must be configured in operator and network settings. State-changing methods require explicit permission and per-request confirmation.
- **Compare** selects saved snapshots and accepts optional policy and assertion JSON. The server validates and evaluates the request.
- **Reports** renders persisted verdicts, severity counts, assertion results, JSON Pointer paths, differences, and report export.
- **History** uses stable pagination and opens persisted reports.
- **Network & Security** manages validated local/external target permissions, origins, timeout, and response-size settings within the server operator’s limits.

The UI has graphite/slate dark and light themes, keyboard-operable controls, responsive layouts, and explicit offline, unauthorized, empty, loading, and API error states. It renders server results rather than mock metrics.

## API and token handling

`frontend/src/api.ts` defines the client and JSON wire types for [the REST API contract](api.md). Requests use same-origin `/api/v1`, `credentials: same-origin`, `cache: no-store`, and a bearer header. The access token exists only in React component state; it is not stored in localStorage, sessionStorage, a URL, build output, or application logs. Disconnect clears it.

The UI does not bypass authorization, exact Host/Origin checks, limits, target allowlists, redaction, or method authorization. The server decides whether each capture target is allowed. External hostname lookups use the validated address list for connection dialing; external requests require HTTPS and allow only GET/HEAD. See [Security](security.md) and [Network settings](network-settings.md).

## Development

Install the locked dependencies and start the Blood API server with a local token and an allowed Origin for the Vite dev server (default `http://127.0.0.1:5173`). The API’s exact `allowed_hosts` must match the address and port used by Vite’s proxy.

```sh
cd frontend
npm ci
BLOODPROBE_API_ORIGIN=http://127.0.0.1:8787 npm run dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api` to Blood for local development; production uses same-origin API requests. Use the token from the protected API config file in the dashboard connection form.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run browser:demo
```

The full browser integration requires a running Blood server, isolated database, temporary test token, local fixture, and Chromium. Set `BLOODPROBE_TEST_TOKEN`, then run `npm run browser:smoke`. The optional `npm run browser:volatile-headers` command requires its saved PokéAPI QA snapshots. The static demo test uses synthetic in-browser state and performs no API or external requests.

## Production static serving

Build from `frontend/`, then set `static_root` in the protected server config to the trusted build directory (for example `./frontend/dist`). Requests under `/api/` stay on API routes; other GET requests under the trusted root use Blood’s static-file API with traversal protection. `static_root` is optional and unset by default.

For Docker, publish the server port on host loopback only. A host-local target is not the container’s `127.0.0.1`; use a Docker host gateway only when explicitly allowlisted. Keep cleartext HTTP limited to configured local development targets.
