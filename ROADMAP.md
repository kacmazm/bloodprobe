# Roadmap

BloodProbe is an independent community project exploring a practical API regression-testing application built with Blood. The roadmap tracks product capabilities rather than internal development tasks.

## Available in the current source

- Native Blood CLI and authenticated REST API.
- HTTP snapshots with explicit redaction and a versioned JSON format.
- Deterministic semantic JSON and UTF-8 text comparison.
- Configurable regression policy and assertions.
- Local SQLite persistence and history.
- Static React dashboard with network settings, reports, history, and volatile-header comparison options.
- A separate synthetic static demo for GitHub Pages; it does not run the Blood backend.
- Verified Linux amd64 package and Ubuntu 24.04 runtime checks.

## Potential follow-up work

- Binary request and response body support.
- IPv6 dialing after the pinned Blood transport supports it safely.
- Additional operating systems and architectures after repeatable builds and integration checks exist for each target.
- More comprehensive comparative and load testing, if the project develops a concrete need for it.

These items are not release claims. See [engineering notes](docs/engineering-notes.md) and [known security constraints](docs/security.md) for verified behavior and limitations.
