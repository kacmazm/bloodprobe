# BloodProbe

![BloodProbe logo](assets/bloodprobe-mark.svg)

**API behavior analysis and regression testing, built in Blood.**


https://github.com/user-attachments/assets/639d60a7-8c49-41ee-9a69-859553433874



[![Watch the BloodProbe launch film](frontend/public/media/bloodprobe-launch-poster.webp)](https://kacmazm.github.io/bloodprobe/media/bloodprobe-launch-intro.mp4)

[Watch the Launch Film](https://kacmazm.github.io/bloodprobe/media/bloodprobe-launch-intro.mp4) · [Live Demo](https://kacmazm.github.io/bloodprobe/demo/) · [Download Release](https://github.com/kacmazm/bloodprobe/releases)

The launch film uses original programmatic motion graphics, FFmpeg, and AI-generated instrumental audio. It was not rendered with Bloodshot.

BloodProbe captures redacted HTTP exchanges as versioned snapshots, compares a baseline with a candidate, applies explicit regression policies and assertions, and keeps reports in a local SQLite database. A native Blood executable provides the CLI and authenticated REST API; the dashboard is a static React application served by that API process.

BloodProbe was created after an extensive study of the Blood programming language, its official documentation, standard library, package ecosystem, and compiler toolchain.

The goal was not simply to write another API testing tool, but to explore how Blood performs when building a complete, practical, and independently usable application.

Rather than relying on small examples or isolated experiments, BloodProbe brings together HTTP networking, persistent storage, semantic comparison, regression testing, a native CLI, a REST API, and a web dashboard in a single project.

This is an independent community project. It is not an official project of [Blood](https://github.com/anomalyco/blood) or Anomaly. See [blood-lang.org](https://blood-lang.org) for the language project.

![BloodProbe dashboard](docs/screenshots/dashboard-overview-dark.png)

## What it does

API contracts often change through small response shifts that are easy to miss in manual checks. BloodProbe stores a redacted baseline, compares later exchanges, and turns observed differences and explicit assertions into reviewable verdicts.

- Captures HTTP requests and responses into portable JSON snapshots.
- Compares JSON semantically (object order and insignificant whitespace do not matter) and compares non-JSON UTF-8 bodies as text.
- Classifies differences using configurable regression policies and assertions.
- Persists projects, snapshots, comparisons, and reports in local SQLite.
- Serves a local dashboard with project, snapshot, comparison, report, history, and network settings views.
- Supports configurable ignored JSON Pointer paths and exact, case-insensitive ignored response header names. Ignored names are recorded in each report.
- Redacts configured credentials and sensitive fields before snapshots are persisted.

![Comparison report](docs/screenshots/comparison-volatile-headers-pass.png)

## Interactive demo

The [static dashboard demo](https://kacmazm.github.io/bloodprobe/demo/) uses synthetic fixtures in the browser. Its visible demo-mode banner explains that no Blood server is running and no visitor credentials or external requests are used. The real dashboard remains the static frontend served by a BloodProbe API server.

## Quick start

The release target is Linux x86-64 (amd64). Install the release archive as described in [the installation guide](docs/install.md). The package contains the BloodProbe executable and static dashboard assets; Node.js and the Blood compiler are not needed at runtime. The Linux runtime must provide glibc and `libm` (the verified build linked only those dynamic libraries).

```sh
tar -xzf bloodprobe-v0.1.0-linux-amd64.tar.gz
cd bloodprobe-v0.1.0-linux-amd64
./bin/bloodprobe --version
./bin/bloodprobe --db ./data/bloodprobe.sqlite init
./bin/bloodprobe --db ./data/bloodprobe.sqlite project create --id catalog --name catalog
```

Capture two responses from an explicitly authorized local fixture, then compare them:

```sh
./bin/bloodprobe --db ./data/bloodprobe.sqlite snapshot \
  --project catalog --id baseline-1 \
  --url http://127.0.0.1:18088/fixtures/json --role baseline

./bin/bloodprobe --db ./data/bloodprobe.sqlite snapshot \
  --project catalog --id candidate-1 \
  --url http://127.0.0.1:18088/fixtures/json --role candidate

./bin/bloodprobe --db ./data/bloodprobe.sqlite compare \
  --project catalog --baseline baseline-1 --candidate candidate-1 --run run-1
```

The CLI's final status follows the documented exit-code contract: `0` pass, `1` failed regression, `2` invalid input, and `3` operational error or inconclusive result. See the [CLI reference](docs/cli.md).

## Dashboard

The dashboard is served from the same Blood process. Make a private config file from [`config/bloodprobe.example.json`](config/bloodprobe.example.json), replace the example token with a randomly generated value of at least 32 characters, and set restrictive file permissions:

```sh
cp config/bloodprobe.example.json bloodprobe.json
chmod 600 bloodprobe.json
# Edit access_token and, if needed, the exact Host and Origin values.
./bin/bloodprobe serve --config ./bloodprobe.json
```

Open the configured loopback address (the safe example uses `http://127.0.0.1:8787`). Enter the token into the dashboard session; it is held in memory and is not stored in browser storage. Configuration details and the complete API contract are in [REST API](docs/api.md) and [Network settings](docs/network-settings.md).

## Architecture

```mermaid
flowchart LR
  CLI[Blood CLI] --> App[Blood application services]
  UI[Static React dashboard] --> API[Blood REST API]
  API --> App
  App --> HTTP[HTTP execution]
  App --> Snap[Snapshot and redaction]
  App --> Diff[Semantic comparison]
  App --> Reg[Regression policy and assertions]
  App --> DB[(SQLite)]
```

The backend is a modular monolith. Pure comparison and regression logic is separated from network and persistence effects. More detail: [architecture](docs/architecture.md), [snapshot format](docs/snapshot-format.md), [semantic comparison](docs/semantic-diff.md), and [regression policy](docs/regression-policy.md).

## Security model

- The API binds to loopback by default and requires a bearer token for data and mutation routes.
- Host and Origin checks are exact; wildcard CORS is not enabled.
- Target execution is restricted by server operator permissions and an exact origin allowlist. External HTTPS requires an explicit operator capability and a saved network setting. Only GET and HEAD are available for external targets. State-changing methods require two independent opt-ins.
- Redirects are disabled. Secret redaction happens before snapshot serialization and persistence.
- The dashboard's network controls cannot exceed server operator permissions. Keep the API private and protect the config file.

See [the API security contract](docs/api.md#security-and-limits), [security model](docs/security.md), and [security policy](SECURITY.md). Blood 0.0.23 is an early toolchain; this release does not claim a formal security audit.

## Supported platform and limitations

The only distribution target prepared here is **Linux x86-64 (amd64)**. It was built and inspected in the Ubuntu 24.04 `linux/amd64` development container. Native macOS, Windows, ARM64, and other distributions are not claimed as supported. A clean, compiler-free runtime check is still required before release readiness can be declared.

Blood 0.0.23's networking and TLS capabilities are version-specific. External hostnames are subject to the verified resolution and destination checks described in [Network settings](docs/network-settings.md); external requests are restricted to HTTPS GET/HEAD and redirects are disabled. Binary response bodies are not supported by the current snapshot model. Unknown secrets cannot be automatically detected. See [known limitations](docs/development.md#known-limitations).

## What this project explores

BloodProbe exercises Blood 0.0.23 across a modular application rather than a single sample: typed domain models and errors, effect boundaries, HTTP client and server adapters, JSON serialization, SQLite repositories, transactions and migrations, native command parsing, process execution and exit codes, and a real test suite. The frontend build is static and is integrated with the native server without a Node.js production process.

The pinned Docker environment and persistent compiler cache make the build setup repeatable. Recorded engineering evidence includes a Linux amd64 executable, a compiler-free runtime check, frontend bundle output, and point-in-time process observations. It does **not** contain comparable cold-versus-cached compiler timings or a compiler-cache growth series. Those measurements are not inferred here.

## What we learned

**Implementation evidence:** Blood 0.0.23 supported the project’s typed domain and error modeling, HTTP request/response flow, JSON handling, SQLite persistence, CLI, API server, and test execution for the verified Linux amd64 build. The recorded uncached suite executed 95 backend tests. A compiled executable and static dashboard package ran in the documented clean Ubuntu runtime without a Blood compiler, Node.js, npm, or a separate SQLite server.

**Measured observations:** The refreshed Linux amd64 executable is 8,644,952 bytes and the compressed release archive is 4,962,169 bytes. One recorded server RSS and Docker memory snapshot are observations, not benchmarks. CPU performance, throughput, concurrency limits, peak memory under load, and compilation speedups were not measured. See [engineering notes](docs/engineering-notes.md) for the exact evidence and scope.

**Qualitative observations and limits:** The project demonstrates that Blood’s package and standard-library APIs can support a multi-module application with separated effects and real integration tests. Blood 0.0.23 remains early software: APIs and ecosystem coverage are limited, and the project encountered boundaries that required explicit restrictions, including unsupported binary response bodies and narrowly scoped external request policies. This is implementation experience, not a claim of formal verification, production certification, or comparative performance.

## Development

Development and verification use the pinned Blood 0.0.23 compiler in the Ubuntu 24.04 `linux/amd64` Docker environment. React and TypeScript are used only to build static dashboard assets; Node.js is not a production runtime dependency.

```sh
docker compose build blood
docker compose run --rm --workdir /workspace/backend blood blood check
docker compose run --rm --workdir /workspace/backend blood blood lint
```

The contributor workflow, test commands, and verification evidence are summarized in [Development](docs/development.md) and [Engineering notes](docs/engineering-notes.md). Follow [CONTRIBUTING.md](CONTRIBUTING.md) for changes and review expectations.

## Documentation

- [CLI](docs/cli.md) · [REST API](docs/api.md) · [Dashboard](docs/dashboard.md)
- [Architecture](docs/architecture.md) · [Persistence](docs/persistence.md)
- [Snapshot format](docs/snapshot-format.md) · [Semantic comparison](docs/semantic-diff.md)
- [Regression policies](docs/regression-policy.md) · [Network settings](docs/network-settings.md) · [Security model](docs/security.md)
- [Installation](docs/install.md) · [Development](docs/development.md) · [Engineering notes](docs/engineering-notes.md)

Project links: [Repository](https://github.com/kacmazm/bloodprobe) · [Releases](https://github.com/kacmazm/bloodprobe/releases) · [Roadmap](ROADMAP.md)

## License

BloodProbe is distributed under the MIT License. See [LICENSE](LICENSE). Third-party notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

BloodProbe is more than an API regression testing tool.
It is an exploration of what an emerging programming language
can achieve when taken beyond small examples and into
real-world software development.

Built out of curiosity. Tested through engineering.
Shared with the open-source community.
