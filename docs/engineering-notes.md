# Engineering notes

This document records verified implementation facts and measurements for BloodProbe v0.1.0. Observations retain their original scope; they are not benchmarks or claims of formal verification.

## Toolchain and package

- Blood compiler: `0.0.23`, pinned in `workspace.blood` and checksum-verified in `Dockerfile`.
- Backend build and tests: Ubuntu 24.04, `linux/amd64`, through Docker Compose. Compiler and package data use the persistent `blood-cache` volume.
- Frontend build: React 19, strict TypeScript, Vite, Tailwind CSS, and Lucide. Node.js is used for build and tests, not as a production runtime.
- Verified distribution target: Linux x86-64 (amd64) on Ubuntu 24.04. Other operating systems and architectures are not claimed as supported.

## Verification evidence

The recorded final backend suite used verdict caching disabled and executed **95/95** Blood tests. Blood check and lint passed. The frontend typecheck and lint passed, and Vitest reported **17/17** tests passing. A real Chromium run against the Pages-prefix static artifact checked direct demo navigation, refresh, Pass/Warning/Fail fixture flows, ignored volatile headers, assertions, history, light/dark themes, mobile layout, and the absence of API or external requests.

The real dashboard was also exercised against the Blood server and local HTTP fixture. Browser checks covered authenticated and unauthorized sessions, offline handling, keyboard navigation, theme switching, untrusted project-name rendering, redaction, project and snapshot capture, passing and failing reports, snapshot pagination, history, and mobile layout. A separate external read-only capture check returned HTTP 200 for both captures; its report was `PassWithWarnings`, so it was not recorded as a clean pass. The saved-snapshot header-filtering check confirmed that excluding the configured volatile headers removes those header warnings while an unrelated JSON type change remains detectable.

The compiled executable passed a clean Ubuntu 24.04 runtime check without the Blood compiler, Node.js, npm, SQLite CLI, or a separate SQLite server. Version output, database initialization, project creation, and project listing succeeded. `ldd` showed `libm.so.6`, `libc.so.6`, and the standard dynamic loader.

`npm audit --audit-level=moderate` completed with registry access and reported **0 vulnerabilities** for the locked frontend dependency tree at the time of the check. Advisory results can change as upstream data changes.

## Size and resource observations

- Linux executable: **8,644,952 bytes**.
- Deterministic compressed archive: **4,956,270 bytes** in the final package verification. Two consecutive builds produced the same SHA-256. The archive is rebuilt from normalized timestamps, ownership, and sorted paths.
- Final Vite output: shared JavaScript chunk 231.47 kB, dashboard entry 44.90 kB, demo entry 23.33 kB, dashboard CSS 40.57 kB, demo CSS 4.55 kB. Vite reports gzip sizes separately during build.
- A compiler cache observation was **1.1 GiB**. It was stored separately from application artifacts.
- A single server process RSS observation was approximately **16.1 MiB**. A Docker memory snapshot was **267 MiB of 3.82 GiB** while the toolchain container was active.

These are single-point observations. No load, throughput, CPU, peak-memory, or cross-language performance benchmark was run. Cold-versus-cached compilation timings and a compiler-cache growth series were not recorded. No speedup or resource-efficiency claim is inferred from the observations.

## Blood implementation observations

Blood’s typed enums and structs represent requests, outcomes, snapshots, differences, policies, assertions, and verdicts. `fails { E }`, service interfaces, layers, and `provide` keep typed failures and host effects at module boundaries. Unit tests use deterministic service implementations; integration tests use the real pinned HTTP client and a local Blood fixture.

The project uses Blood’s official HTTP, SQL, and SQLite packages, JSON support, filesystem services, CLI argument and process APIs, and HTTP server APIs. SQLite schema changes use checksummed forward migrations, prepared parameters, and transactions. The native executable also serves the static dashboard assets without a Node.js server.

The end-to-end implementation is evidence that this pinned compiler and package set can build the tested modular application. It does not establish ecosystem maturity, portability beyond the verified target, cryptographic assurance, or formal verification.

## Known technical limits

- Snapshot bodies are UTF-8 strings; binary response capture is unsupported.
- Redaction is rule-based. Unknown credentials and secret values outside configured headers, query names, or JSON fields cannot be detected automatically.
- External target execution is bounded by the server operator and saved exact-origin settings. It uses HTTPS and GET/HEAD only, with validated DNS results, certificate verification, and redirects disabled. The pinned Blood transport supports IPv4 dialing only.
- Blood 0.0.23 and its TLS implementation are early software and have not received an independent security audit.
- Native macOS, Windows, ARM64, and other Linux distributions have not been verified.
