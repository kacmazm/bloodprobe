# Semantic comparison

The comparison engine compares two validated version 1 snapshots in memory. It does not perform network, filesystem, or database work. Snapshot IDs, request contents, capture timestamps, and execution durations are metadata and are not compared. A single duration sample is never interpreted as a performance regression.

## Difference paths and ordering

Paths use JSON Pointer syntax. The response status path is `/response/status_code`; response headers are under `/response/headers/<lowercase-name>`; response bodies begin at `/response/body`. Property names escape `~` as `~0` and `/` as `~1`. Array indexes are decimal path segments. Ignored paths match the exact path and its descendants.

Differences are emitted deterministically: status, case-normalized headers sorted by name, then body traversal. JSON object members are sorted by key before traversal; arrays remain in source order. Added and removed object properties use `JsonFieldAdded` and `JsonFieldRemoved`; added and removed array items use `ArrayItemAdded` and `ArrayItemRemoved`; value and type changes use `JsonValueChanged` and `JsonTypeChanged`. Duplicate-key objects produce an explicit `JsonDuplicateKeys` difference at the ambiguous object path and are not treated as equivalent.

## JSON and text rules

JSON whitespace and object member ordering do not affect results. Arrays are order-sensitive. Null, booleans, strings, and numbers are compared by JSON type and exact source value. Numbers are compared as JSON number lexemes, with no conversion to floating point; therefore `1`, `1.0`, and `1e0` are distinct representations. Added/removed and changed JSON values include the JSON raw value after snapshot redaction.

Bodies that look like JSON but are malformed return `MalformedJson`; a JSON/text format transition produces `BodyFormatChanged`. Other UTF-8 text bodies are compared byte-for-byte as strings. Changed text bodies report `[text body omitted]` markers instead of copying arbitrary text into a report. Empty bodies compare as empty text.

## HTTP outcomes and headers

HTTP status codes are compared directly, including 4xx/5xx. Header names compare case-insensitively. Repeated values are retained and compared as an ordered list; changing their order is a difference. `ignored_headers` uses case-insensitive exact-name matching and is empty by default. The dashboard's optional volatile-header preset offers `date`, `age`, `cf-ray`, and `report-to`; it is disabled by default, and only checked names are excluded. Manually added header names are also exact matches. The applied ignored names are included in the persisted regression report. Standard credential headers are redacted by the snapshot layer; callers can add header names through `RedactionConfig.sensitive_header_names`.

Ignoring response headers never modifies stored snapshots. Status, body, JSON, assertions, and all other response header comparisons continue normally. The default preset does not include security or contract headers; adding any extra name is an explicit user choice shown in the report.

Response-to-error and error-to-response transitions are `OutcomeChanged`. Different typed errors are `ExecutionErrorChanged`. Error variants are rendered as safe type labels without transport strings.

## Redaction and limits

Comparison re-applies snapshot redaction before examining values. Configure `sensitive_json_fields` for application-specific secrets; configured query parameters are redacted in the snapshot request but request URLs are not themselves diffed. Rule-based redaction cannot recognize arbitrary secret data. Consumers must provide appropriate names for their API. Authorization, cookie, Set-Cookie, and recognized API-key headers are redacted by default.

`CompareOptions` defaults to depth 64, a 16 MiB encoded input cap per snapshot, and 1000 differences. Any exceeded cap returns an explicit error; it never returns a partial list as success. Depth counts from the response body root. Blood 0.0.23 reports malformed cursor traversal without reliable source-side attribution here, so `MalformedJson.side` is `2` for malformed JSON found during comparison.

## Scope and known limitations

- Content type is not used to force JSON parsing. Valid JSON-shaped values are parsed; malformed object, array, quoted-string, numeric, or literal-looking values fail parsing. Non-JSON text is exact.
- Numeric equality is lexical, not mathematical. This keeps precision deterministic and avoids floating-point loss.
- Duplicate JSON object keys make that object ambiguous; the engine reports a difference rather than selecting a duplicate value.
- Bodies and headers are UTF-8 strings; binary response bodies are unsupported by the current domain and snapshot format.
- Latency, request changes, capture time, snapshot IDs, and persistence are out of scope for semantic diff.
