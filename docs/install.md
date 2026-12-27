# Installation

The initial release package targets Linux x86-64 (amd64). Other operating systems and architectures are not currently advertised.

## Install from an archive

Download `bloodprobe-v0.1.0-linux-amd64.tar.gz` and its `.sha256` file from the release page, then verify and extract it:

```sh
sha256sum -c bloodprobe-v0.1.0-linux-amd64.tar.gz.sha256
tar -xzf bloodprobe-v0.1.0-linux-amd64.tar.gz
cd bloodprobe-v0.1.0-linux-amd64
./bin/bloodprobe --version
```

The archive contains the executable, static dashboard assets, example API config, installation guide, MIT licenses, and third-party notices. The verified binary dynamically links to `libc` and `libm`; it does not need the Blood compiler, Node.js, npm, or a separate SQLite server. Confirm the requirements for a specific release with `ldd ./bin/bloodprobe`.

## CLI only

Create a database and project:

```sh
./bin/bloodprobe --db ./data/bloodprobe.sqlite init
./bin/bloodprobe --db ./data/bloodprobe.sqlite project create --id catalog --name catalog
```

See [CLI reference](cli.md) for capture, compare, report, history, JSON output, and exit codes. Target origins must be authorized by the server/application policy; examples using loopback fixtures require an explicitly configured local test target.

## Run the dashboard and API

Copy the sample config to a private local file, replace the token with a random value, then restrict permissions:

```sh
cp config/bloodprobe.example.json bloodprobe.json
chmod 600 bloodprobe.json
```

Edit `access_token` before starting. Configure exact `allowed_target_origins` only for targets you intend to call. External target access and state-changing requests remain disabled unless both the operator and persisted network settings permit them. Keep `bind_any` false for local use.

```sh
./bin/bloodprobe serve --config ./bloodprobe.json
```

Open the loopback URL matching `port`, `allowed_hosts`, and `allowed_origins`. The dashboard assets are served by Blood; no Node process is used at runtime. The bearer token is entered into the dashboard session and held in memory only.

For container development and compatibility, see [Development](development.md). Docker is not a universal release runtime requirement.
