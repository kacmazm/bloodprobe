# BloodProbe snapshot format

## Version 1

Snapshots are one UTF-8 JSON object serialized with Blood 0.0.23 `std.Json`. Field order follows the declared `Snapshot` struct, making output deterministic for identical typed input. `format_version` is required and must equal `1`; an unknown version is rejected rather than interpreted as version 1.

| Field | Type | Meaning |
| --- | --- | --- |
| `format_version` | `u16` | Snapshot format version (`1`) |
| `id` | UTF-8 string | Caller-supplied snapshot identifier; cannot be empty |
| `request` | `TestRequest` | Method, URL, ordered headers and optional UTF-8 body |
| `outcome` | tagged `ExecutionOutcome` | Full HTTP response or typed `ExecutionError` |
| `duration_ms` | `u64` | Monotonic execution duration, rounded down to milliseconds |
| `captured_at_ms` | `u64` | Capture time in Unix epoch milliseconds, supplied by the capture caller |

A response outcome contains status code, ordered response headers and UTF-8 body. Header order and duplicates are significant and retained. HTTP 4xx/5xx are response outcomes. A transport failure is stored in `outcome` with its typed error variant and has no synthetic response.

`id`, `format_version`, `captured_at_ms`, and `duration_ms` are snapshot metadata. Request and outcome form the behavioral payload used by comparison policy; capture time and duration are not compared.

## Redaction

Before encoding and after decoding, the engine redacts these header names case-insensitively: `Authorization`, `Proxy-Authorization`, `Cookie`, `Set-Cookie`, `Api-Key`, `X-Api-Key`, `ApiKey`, `X-Goog-Api-Key`, `X-Auth-Token`, and `X-Api-Token`. Duplicate matching headers remain as duplicate entries, with each value replaced by `[REDACTED]`.

`RedactionConfig.sensitive_query_parameters` lists additional query names to redact. Names are compared case-insensitively after percent decoding; the original encoded key is retained. `sensitive_json_fields` lists object member names to redact recursively in request and response JSON bodies. Matching values become the JSON string `"[REDACTED]"` (including when the original value was a number, array, object or null).

Non-JSON UTF-8 bodies are preserved. If body text begins with `{` or `[` and JSON field redaction is configured, malformed JSON causes snapshot creation to fail instead of writing that body unchanged. Structural JSON redaction compacts whitespace, while retaining field order and duplicate keys.

Redaction is rule-based. It cannot discover arbitrary secrets, unknown credential header names, secrets embedded in non-JSON text, query parameters not listed in the config, or JSON members not listed in the config. Callers must configure fields relevant to their API. IDs and unrelated metadata are not automatically scanned for secrets.

## Validation and size limits

`Snapshot.deserialize` rejects malformed JSON, missing or invalid typed fields, empty IDs, empty request URLs, invalid header names/values, response status values outside `100..=999`, unsupported versions, invalid UTF-8 files and documents over the configured byte limit. The default whole-document limit is 16 MiB (`SNAPSHOT_DEFAULT_MAX_BYTES`); callers can provide another `SnapshotLimits.max_bytes`. File import checks the file length and uses a bounded regular-file read.

## File export

`bloodprobe.snapshot.files.export_file` serializes only after redaction. It holds an advisory lock at `<target>.bloodprobe-lock`, checks for an existing target under that lock, then calls Blood `std.sys.Fs.write`, which uses a sibling temporary file and atomic rename. A new file uses mode `0600` masked by the host umask. The lock file remains beside the snapshot. Writers that do not honor the advisory lock can race the existence check; ordinary BloodProbe writers do honor it.

The file exporter writes JSON only. Binary response bodies remain outside this format version.
