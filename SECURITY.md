# Security policy

## Supported versions

Until a stable release policy is established, security fixes are developed against the latest source on the default branch. BloodProbe v0.1.0 is an early release and does not claim a formal security audit.

## Reporting a vulnerability

Please do not report exploitable vulnerabilities in a public issue. Use GitHub's private vulnerability reporting for the repository when it is enabled. If that channel is unavailable, contact the repository maintainers through the contact method on the GitHub profile and request a private security-reporting channel. Do not send credentials or real customer data.

Include affected version/commit, environment, a minimal reproduction, impact, and any proposed mitigation. Allow maintainers a reasonable opportunity to investigate and coordinate a fix before public disclosure.

## Operational guidance

Keep the API bound to loopback unless an operator has explicitly configured a protected deployment. Protect the server config file and token. Use synthetic or appropriately redacted data. Do not enable external targets or state-changing methods unless the operator understands the configured origin allowlist and request behavior. See the [security model](docs/security.md), [API security and limits](docs/api.md#security-and-limits), and [network settings](docs/network-settings.md).
