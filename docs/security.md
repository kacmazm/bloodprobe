# Security model and findings

BloodProbe is designed for local use. The API binds to loopback by default, keeps its bearer token in a protected server configuration file, and enforces server-side limits even when requests originate from the dashboard or CLI.

## API boundary

- Data and mutation routes require a bearer token. The dashboard keeps the token in component memory; it is not stored in browser storage, URLs, build assets, or logs.
- Host and Origin values are checked exactly. Wildcard CORS is not enabled.
- Request body sizes, pagination, timeouts, and response sizes have server-configured bounds. Oversized responses fail explicitly instead of being silently truncated.
- API inputs cannot choose database or arbitrary filesystem paths. Static assets are served only under an operator-configured trusted root; symlink and path traversal checks reject access outside it.
- State-changing target requests require operator permission, saved network permission, and a per-request opt-in. Requests are not automatically replayed.

## Outbound target controls

The operator configuration is an upper bound. Saved settings cannot grant a capability that the operator has denied. Each capture must match an exact authorized origin. External access defaults off and, when enabled by both layers, is restricted to HTTPS `GET` and `HEAD`. Redirects are disabled.

For DNS names, the server resolves once, rejects empty, malformed, private, loopback, link-local, reserved, or mixed unsafe answer sets, and passes the same validated address vector to the pinned Blood HTTP client’s dial path. TLS uses system trust roots, hostname identity verification, and the URL host for SNI. The verified dialer supports IPv4 only; there is no unverified fallback transport. Local cleartext HTTP requires an explicitly configured canonical private IPv4 origin and operator permission.

Actual tests covered unsafe DNS answer sets, external access default-off, origin and operator authorization, state-changing method rejection, redirect behavior, certificate-verified external HTTPS captures, and settings persistence through restart. This verifies the behavior of the pinned software; it is not a production security certification. Blood 0.0.23 and its TLS implementation have not had an independent security audit.

## Data, storage, and browser handling

- Snapshot redaction runs before serialization and persistence. Standard authorization, cookie, and API-key headers are covered, with configurable sensitive query names and JSON fields.
- Reports avoid raw changed text and assertion values. Redaction is rule-based and cannot discover arbitrary secrets, unknown field names, or credentials embedded in plain text.
- SQL values are bound parameters. Persistence tests cover parameterized query behavior, constraints, transaction rollback, migration checks, and reopen persistence.
- Dashboard text is rendered as text, not trusted HTML. Browser tests exercised hostile response/project names and static path traversal attempts.
- Configuration files should be owned by the user and restricted (for example mode `0600`). The tested Blood file APIs do not provide a verified startup permission check, so operators must enforce this at the filesystem level.

## Limitations

The body model accepts UTF-8 text, not arbitrary binary content. IPv6 dialing is unsupported by the pinned client. External API requests can still have effects despite using GET or HEAD if the remote service violates expected semantics. Keep target origins narrow and use synthetic or appropriately redacted data. Do not expose the local API server publicly without an independently designed deployment security review.

See [REST API security and limits](api.md#security-and-limits) and [Network settings](network-settings.md) for operational configuration.
