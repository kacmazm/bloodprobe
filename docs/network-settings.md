# Network & Security settings

BloodProbe stores target-network settings in SQLite. The dashboard reads and updates them through authenticated `GET` and `PUT /api/v1/settings/network` requests. Updates are validated by Blood, serialized as one JSON value, and committed with one parameterized SQLite upsert. The API reads the saved record before each capture, so a saved change applies to the next capture without restarting the server.

## Settings model

```json
{
  "local_api_access_enabled": true,
  "external_api_access_enabled": false,
  "state_changing_requests_enabled": false,
  "authorized_origins": ["http://127.0.0.1:18088"],
  "request_timeout_ms": 10000,
  "max_response_bytes": 8388608
}
```

External access and state-changing requests start disabled. The operator configuration is an upper bound: `allow_external_targets`, `allow_private_targets`, and `allow_state_changes` default to `false` and the dashboard cannot enable a capability that the operator did not grant. User settings can narrow those permissions. Every capture must also match one exact saved origin. External requests support only HTTPS `GET` and `HEAD`; local HTTP is restricted to explicit canonical private IPv4 origins. Origins cannot contain user information, paths, query strings, fragments, wildcards, or noncanonical host forms.

Timeout values are limited to 100–60,000 ms. Response sizes are limited to 1 KiB–8 MiB. Requests over the response limit fail as typed execution outcomes and are not silently truncated. Redirects are not followed. Local state-changing capture requires the operator permission, the saved setting, and a per-capture opt-in.

## Blood 0.0.23 transport investigation

The locked official `http` package source was inspected at the exact dependency commit recorded in `package.lock`. Its URL parser rejects user information and malformed host/port forms. `ClientFetch` performs hostname lookup, applies its private-address policy, passes the resolved address vector into the dial path, and uses the parsed URL hostname to configure TLS SNI and certificate identity checking. The TLS client uses system trust roots. The fetch path is single-hop and does not automatically follow redirects. Connect, header, idle, and total timeouts are configured by the request provider.

BloodProbe provides a `SafeHostLookup` at the server boundary. It resolves each DNS hostname once, rejects an empty answer or any invalid, private, loopback, link-local, or reserved answer, and returns that same list for the package's validation and connection. Rejecting the whole answer set prevents a mixed public/private answer from falling through to a private address. Explicit local IPv4 literals are handled separately and remain behind operator and saved-origin checks. This avoids a second DNS lookup between validation and connection.

The pinned package's current dial implementation supports IPv4 only. A hostname with only IPv6 answers therefore cannot currently connect; no fallback transport is introduced. Blood 0.0.23 and its TLS package are pre-alpha and their cryptography has not been independently audited. Successful tests establish behavior of this pinned implementation, not production-grade security certification. Binary response preservation remains unsupported by the current UTF-8 snapshot model.

## API

`GET /api/v1/settings/network` returns a `NetworkSettingsView` with the saved `settings` and three operator permission flags: `local_access_permitted`, `external_access_permitted`, and `state_changes_permitted`. It never returns the token or the server's private configuration.

`PUT /api/v1/settings/network` accepts the settings model above and returns the updated view. It requires the existing bearer token, rejects malformed or unsafe origins and out-of-range limits with 422, and rejects settings that exceed operator permission with 403. A failed update leaves the previous SQLite value intact.

The frontend keeps its bearer token in component memory, sends it only in the Authorization header, and does not store it in localStorage or include it in URLs. The API performs all security checks again for every capture; the settings page cannot bypass target validation.

## Operational boundaries

- Bind the server to loopback and keep the token in a user-only config file.
- Leave `allow_external_targets` false unless the operator intentionally permits the feature.
- Add only origins you control or have permission to test. External support is read-only at the HTTP method level, but GET endpoints can still have side effects on the remote service.
- Never add credentials to a URL. Existing snapshot redaction remains active; add project-specific secret names to the server redaction config.
- Access-token authentication does not replace Host and Origin validation. No wildcard CORS is enabled.
- The dashboard cannot change the server's Host/Origin policy, database path, bind address, or token.
