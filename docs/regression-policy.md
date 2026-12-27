# Regression policy and assertions

The regression engine turns semantic differences and explicit assertions into a deterministic report. Classification is descriptive policy. `breaks_contract` is a separate decision, so a severity label alone does not claim a contract violation.

## Default policy version 1

| Category | Default severity | Contract violation | Behavior |
| --- | --- | --- | --- |
| HTTP status change | Error | Yes | Changed response status is treated as breaking by default. |
| Removed JSON field | Error | Yes | Missing fields are breaking by default; callers can override this policy. |
| Added JSON field | Info | No | Optional additions do not fail a test by default. |
| JSON type change | Error | Yes | A changed JSON type is breaking by default. |
| JSON value change | Warning | No | A changed value alone is not asserted to be a breaking change. |
| Array item added/removed | Error | Yes | Array structure changes are breaking by default. |
| Response header change | Warning | No | Header additions/removals/value changes warn without failing by default. |
| Response/error transition | Critical | Yes | Losing a response to a transport/execution error is breaking. |
| Execution error change | Error | Yes | Typed failure changes are breaking. |
| Other body difference | Warning | No | Format changes or duplicate JSON keys remain visible and require caller policy. |

Callers can replace policy rules and set a policy version. Rules are checked in vector order; the **last matching category rule wins**. A policy rule always sets both severity and contract-violation behavior. This makes an override such as `JsonValueChanged → Error, breaks_contract: true` explicit.

Severity counts include every classified difference. They do not include assertion failures; assertions have their own ordered results. `Info` alone keeps the verdict at Pass. A Warning without a contract violation yields PassWithWarnings. Contract violations or failed assertions yield Fail.

## Verdict precedence

Verdict selection is deterministic:

1. Fail if any policy rule marks a difference as a contract violation or any assertion fails.
2. Otherwise Inconclusive if the baseline failed, comparison returned an error, redaction/validation could not be applied, or an assertion depends on unavailable/redacted data.
3. Otherwise PassWithWarnings if at least one classified difference has Warning severity.
4. Otherwise Pass.

A failed baseline skips baseline comparison and cannot pass. A candidate execution failure remains visible as an outcome difference. Comparison errors are copied into `RegressionReport.comparison_error`; they do not become empty successful comparisons.

## Assertion rules

- `ExpectedStatus` checks a response status. A failed execution makes the assertion inconclusive.
- `JsonPathExists` accepts a JSON Pointer path. Missing paths fail; malformed/unavailable JSON is inconclusive. A redacted value still confirms path existence because the structural field is available.
- `JsonValueEquals` compares valid JSON values through the semantic comparator, so object member order and insignificant whitespace do not matter. Arrays remain ordered and numbers use exact lexeme semantics. A redacted target value is inconclusive.
- `JsonTypeIs` checks null, boolean, number, string, object, or array. A redacted target value is inconclusive.
- `RequiredHeader` compares names case-insensitively and passes if one or more matching response headers exist.
- `HeaderValueEquals` compares all repeated values and passes if any value matches. A redacted matching header is inconclusive rather than a false failure.
- `DurationBudget` checks the candidate's measured `duration_ms` against an explicit `max_ms`. It is a single-run threshold assertion, not a statistical performance-regression claim.

Assertion results report rule index, rule kind, verdict, optional path, and a safe explanation. Reports never include assertion expected or actual values, response header values, or raw changed text. JSON difference values have already passed through configured snapshot redaction; configure application-specific sensitive JSON field/header names before evaluation.

## Report ordering and limits

The semantic comparator determines difference ordering. Assertion results retain caller rule order. Explanations retain baseline/comparison context followed by non-passing assertion explanations. Severity counts use fixed fields (`info`, `warning`, `error`, `critical`). Reports also preserve `ignored_headers` from comparison options so consumers can see which exact response header names were excluded. `RegressionReport.serialize` uses the pinned compiler's derived JSON encoder, preserving struct field and vector order.

Comparison limits remain configurable through `CompareOptions`: per-snapshot encoded input size, recursive depth, and maximum differences. An exceeded limit is recorded as a comparison error and yields Inconclusive unless an independent assertion already fails, in which case Fail takes precedence.

## Known limits

- Policy categories are deliberate defaults, not a universal API compatibility standard. In particular, whether a removed JSON field is required depends on the caller's contract and can be overridden.
- Array item changes are distinct from object property changes. The engine does not infer requiredness from an API schema.
- Rule matching is by category; there are no path-specific policy selectors yet.
- Redaction is rule-based and cannot discover arbitrary secrets. Callers must configure sensitive fields and headers.
- Duration budgets do not account for repeated samples, percentiles, or environmental noise.
