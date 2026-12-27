# Third-party notices

BloodProbe's own code is distributed under the MIT License in [`LICENSE`](LICENSE).

The backend uses Blood 0.0.23 and its bundled standard library plus the official Blood `http`, `sql`, and `sql.sqlite` packages. The compiled backend may include runtime code originating from the compiler's bundled libraries. The release archive therefore includes the pinned upstream Blood license at [`licenses/blood-v0.0.23-LICENSE`](licenses/blood-v0.0.23-LICENSE) and its complete third-party notice at [`licenses/blood-v0.0.23-THIRD-PARTY-NOTICES.md`](licenses/blood-v0.0.23-THIRD-PARTY-NOTICES.md). BloodProbe's release package contains the compiled application, not the Blood compiler.

The static dashboard bundles React, React DOM, Lucide React, and the React scheduler runtime. The archive includes their upstream license texts under `licenses/frontend/`. Exact versions and integrity hashes are recorded in [`frontend/package-lock.json`](frontend/package-lock.json). Build and test-only packages are not shipped in the release archive.

This summary is not a substitute for reviewing each upstream license when dependency versions or bundled components change.
