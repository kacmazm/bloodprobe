# BloodProbe architecture

BloodProbe is a local-first modular monolith. The backend is one Blood package, `bloodprobe`, with explicit namespaces. This keeps module ownership clear without splitting the application into packages that do not need independent release cycles.

## Module boundaries

| Module | Responsibility | Effects |
| --- | --- | --- |
| `bloodprobe.core` | HTTP methods, requests and responses, execution outcomes and typed errors | None |
| `bloodprobe.execution` | Build HTTP requests and normalize transport results | Official Blood `http.Client` service and monotonic clock |
| `bloodprobe.snapshot` | Versioned snapshots, redaction, JSON encoding and validation | Pure transformations |
| `bloodprobe.snapshot.files` | Bounded JSON import and atomic baseline export | Filesystem |
| `bloodprobe.comparison` | Deterministic semantic comparison and structured differences | Pure |
| `bloodprobe.regression` | Severity policy, assertions, verdicts, and reports | Pure |
| `bloodprobe.persistence` | SQLite migrations, repositories, and history queries | SQL and filesystem |
| `bloodprobe.cli` | Parse arguments and call shared application services | Environment, files, network, database, standard I/O |
| `bloodprobe.api` | Authenticated REST boundary, security checks, and optional static asset serving | HTTP server and shared application services |
| `frontend` | React 19 and TypeScript dashboard built as static files | Browser; same-origin API calls |

Dependency direction:

```mermaid
flowchart TD
  Core[Core domain]
  Execution[HTTP execution]
  Snapshot[Snapshots and redaction]
  Compare[Semantic comparison]
  Regression[Policies and assertions]
  Persistence[SQLite]
  CLI[CLI]
  API[REST API]
  UI[Static dashboard]

  Execution --> Core
  Snapshot --> Core
  Compare --> Core
  Compare --> Snapshot
  Regression --> Compare
  Regression --> Snapshot
  Persistence --> Snapshot
  Persistence --> Regression
  CLI --> Execution
  CLI --> Regression
  CLI --> Persistence
  API --> Execution
  API --> Regression
  API --> Persistence
  UI --> API
```

Core types do not depend on network, filesystem, clock, database, or user-interface code. The CLI and REST API call shared application services; neither duplicates comparison or verdict logic.

## Domain and effects

`HttpMethod`, `TestRequest`, `HttpResponse`, `ExecutionOutcome`, `ExecutionError`, `Snapshot`, `Difference`, `RegressionSeverity`, and `TestVerdict` are strongly typed Blood values. Requests and responses store ordered header vectors, so duplicate headers remain representable.

Pure comparison and policy evaluation are separated from host effects. The execution adapter accepts Blood’s official HTTP client service. Deterministic unit tests provide stub services; integration tests use real local sockets and the Blood fixture server. The monotonic clock measures request duration. Capture timestamps use epoch time and remain separate metadata.

Transport failures are typed outcomes, not thrown away as strings. HTTP 4xx and 5xx remain valid HTTP responses. `fails { E }` propagates errors when the caller needs to handle an operation failure, while safe execution outcome enums describe completed transport attempts.

## HTTP and snapshots

The HTTP adapter supports GET, HEAD, POST, PUT, PATCH, DELETE, and OPTIONS; request headers, URL query strings, UTF-8 bodies, response status and headers, empty bodies, and bounded response capture. It does not follow redirects. Response-size overflow is an explicit error. The body type is UTF-8 text; binary capture is unsupported.

Snapshots use a versioned deterministic JSON format. Header order and duplicates are retained. Rule-based redaction is applied before serialization and persistence. File export is bounded and uses an advisory lock plus an atomic write; cooperating writers cannot replace an existing baseline.

## Semantic comparison and regression

Comparison is a pure transformation over validated snapshots. JSON object order and insignificant whitespace are ignored; array order is preserved. Numbers compare as source JSON lexemes rather than floating-point values. Duplicate object keys are marked ambiguous. Difference paths use JSON Pointer escaping, and results are deterministic. Plain UTF-8 text is compared exactly. Configurable input, recursion, and difference limits return explicit errors.

Policy classification separates severity from whether a change violates the caller’s contract. Assertions can check status, JSON Pointer presence/equality/type, response headers, and explicit single-run duration budgets. A changed value alone does not automatically fail. Failed baselines, unavailable values, and comparison errors cannot silently pass.

## Persistence

The persistence adapter uses the official Blood `sql` and `sql.sqlite` packages. Checksummed forward migrations establish projects, immutable snapshots, comparison runs, regression reports, assertion results, and network settings. User-controlled SQL values are bound parameters. A comparison record, report, and assertions are written in one transaction. Historical pages use stable ordering.

Analysis can be used without a database. The API and CLI call the same services and then persist completed records through the repository boundary.

## CLI, API, and frontend

The native `bloodprobe` executable provides CLI commands and an authenticated REST server. CLI output has stable exit codes and machine-readable JSON mode. API operations validate Host/Origin, authorization, network policy, sizes, timeouts, pagination, and request content on the server.

The dashboard is a static React application. The Blood server can serve the compiled assets from a configured trusted root; `/api/` paths always remain API routes. Node.js is a build and test dependency, not a production server. A separate GitHub Pages demo uses synthetic fixtures and clearly indicates that no Blood backend is running.

## Verification and known constraints

The project is built with Blood 0.0.23 in Ubuntu 24.04 `linux/amd64` Docker. See [engineering notes](engineering-notes.md) for verified tests, package sizes, runtime dependencies, and measurement scope. See [security](security.md) for network and storage controls.

Known constraints include UTF-8-only response bodies, IPv4-only dialing in the pinned HTTP client, rule-based redaction that cannot discover arbitrary secrets, and the early/unaudited state of Blood 0.0.23 TLS. Only Linux amd64 on the tested Ubuntu runtime is claimed as a distribution target.
