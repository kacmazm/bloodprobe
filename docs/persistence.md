# SQLite persistence

BloodProbe persistence is implemented in `backend/persistence/store.blood` under the `bloodprobe.persistence` namespace. The adapter uses the official Blood `sql` and `sql.sqlite` packages pinned in `package.lock`; it does not create a separate database service.

## Schema

| Table | Purpose and constraints |
| --- | --- |
| `schema_migrations` | Created and maintained by Blood's `sql.migrate`; stores migration version, name, and SHA-256 checksum. |
| `projects` | Text primary key, unique non-empty name, and non-negative creation time. |
| `snapshots` | Text primary key, project foreign key with delete restriction, baseline flag constrained to 0/1, and versioned JSON payload. Indexed by project and ID. |
| `comparison_runs` | Text primary key, project/baseline/candidate foreign keys with delete restriction, non-negative creation time, and distinct baseline/candidate IDs. History index sorts by project, creation time, then ID. |
| `regression_reports` | One row per run, cascading with its run; stores policy version, constrained verdict, and the unchanged serialized regression report. |
| `assertion_results` | One row per report assertion, keyed by `(run_id, rule_index)` and stored in report order. |
| `network_settings` | Version 2 singleton row (`id = 1`) containing validated network settings JSON. It has no token, server config, filesystem path, or secret field. |

Migration 1 creates the application schema; migration 2 adds the Network & Security settings row. Both are forward-only Blood migrations. Each migration SQL runs atomically with its migration record. Repeated initialization is a checksum-verified no-op. A database with a recorded migration version newer than this code returns `UnsupportedSchemaVersion`; changing the SQL for an already applied migration is rejected by `sql.migrate`'s checksum check.

## Repository contracts

- `create_project` inserts a project and rejects duplicate IDs/names. `get_project` returns an optional project.
- `save_snapshot` serializes through the versioned snapshot serializer with the supplied `RedactionConfig` before inserting. Snapshot IDs are unique and the repository exposes no update operation; attempting to replace a baseline returns `DuplicateRecord`.
- `get_snapshot` reads and validates the stored snapshot payload with the snapshot deserializer. Invalid persisted JSON becomes `CorruptRecord`.
- `record_analysis` inserts the comparison run, serialized regression report, and ordered assertion results in a single write transaction. Any failed insert rolls back the complete operation.
- `get_report` and `get_assertions` restore typed regression reports and assertion results. `history` returns stable pages sorted by creation time descending, then ID descending; accepted limits are 1–500.
- `get_network_settings` seeds its singleton row from operator-bounded defaults on first read and decodes it as a typed value. `save_network_settings` atomically replaces that single JSON record through a bound parameter; the API validates permissions and all field bounds before calling it.
- Every caller-controlled query value is bound as a SQL parameter. SQL text is fixed by the repository.

## Errors and effects

Repository methods expose `DatabaseError` variants for missing database connections, invalid paths/arguments, duplicate records, absent records, corrupt records, invalid snapshots, constraint failures, unsupported schema versions, transaction failures, SQL syntax errors, and other SQL failures. The adapter maps Blood `sql.Error` values at the persistence boundary.

Database effects remain in `bloodprobe.persistence`. HTTP execution, snapshot comparison, and regression evaluation do not require a database. The file-backed layer is provided by `sql.sqlite.Open`; tests use `sql.sqlite.Memory` or temporary file paths and close/reopen the layer to prove persistence.

## Redaction

Snapshots are passed through the serializer before being bound to SQL, so configured sensitive headers, query names, and JSON fields are redacted before persistence. This is rule-based: unknown secret fields, secrets in non-JSON text, and values not covered by the configured rules cannot be detected automatically. Regression reports inherit the same safe payload semantics.

## Package and runtime notes

The direct dependencies are `sql` 0.1.0 and `sql.sqlite` 0.1.0 from the Blood `v0.0.23` source tag, locked to commit `f3fc22cb0beab5bef698feaf274a7d472deb61af`. `sql.sqlite` brings the official `bsqlite` package. File-backed SQLite uses WAL, `synchronous=NORMAL`, and foreign-key enforcement as provided by the official package. SQLite is local to the application; no network database or third-party database driver is involved.
