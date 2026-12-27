# Contributing

Thanks for helping improve BloodProbe. Changes should preserve the native Blood backend, the documented API and CLI contracts, and the project's local-first security boundaries.

## Before opening a change

1. Search existing issues and documentation for the behavior in question.
2. Keep changes focused and explain user-visible behavior, security implications, and compatibility effects.
3. Do not include credentials, production data, local databases, generated binaries, machine-specific paths, or compiler caches.
4. Add or update tests for behavior changes. Do not turn an unavailable integration check into a claimed pass.

## Toolchains

- Backend and CLI: Blood 0.0.23 in the Ubuntu 24.04 `linux/amd64` Docker image. `workspace.blood` pins the version and the Dockerfile verifies the release archive checksum.
- Frontend: pinned dependencies from `frontend/package-lock.json`; React and TypeScript build static assets only.
- SQLite: the official pinned Blood SQL packages. Do not introduce another database server.

## Verification

From the repository root, the backend commands are run in the container:

```sh
docker compose build blood
docker compose run --rm --workdir /workspace/backend blood blood check
docker compose run --rm --workdir /workspace/backend blood blood lint
```

Run tests with the local fixture according to [Development](docs/development.md). For frontend changes:

```sh
cd frontend
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

Changes to API behavior should include a real process-level integration check. UI changes should be checked in a browser against the Blood server and local fixtures. Record the actual commands and results in the change description.

## Pull requests

Use the pull request template. Include a concise summary, verification evidence, screenshots for visible UI changes, and any known limitation or migration requirement. Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
