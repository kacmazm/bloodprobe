# BloodProbe v0.1.0 release candidate

BloodProbe is an API behavior analysis and regression testing platform built in Blood. This candidate targets Linux x86-64 (amd64).

## Included

- Native Blood CLI and authenticated loopback-first REST API.
- HTTP snapshots, semantic JSON and text comparison, regression policies, and assertions.
- Local SQLite persistence for projects, snapshots, comparison runs, and reports.
- Static React dashboard for capture, comparison, reports, history, and network settings.
- Redaction before snapshot persistence and explicit outbound target authorization.
- Optional exact, case-insensitive ignored response headers, shown in persisted reports.

## Limitations

- Linux x86-64 (amd64) is the only release target verified here. Native macOS, Windows, and other architectures are not claimed.
- Blood 0.0.23 is early software. This project has not completed an independent security audit.
- Binary response bodies are unsupported; unknown secrets require explicit redaction configuration.
- External request behavior is constrained by the pinned Blood networking stack and operator policy; see [Network settings](network-settings.md).
- Remote CI must pass before this candidate is published. No public tag or release has been created.
