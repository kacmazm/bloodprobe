#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
version=${VERSION:-0.1.0}
arch=${ARCH:-linux-amd64}
binary=${1:-"$root/dist/bloodprobe"}
out_dir=${OUT_DIR:-"$root/dist"}
stage="$out_dir/stage/bloodprobe-v$version-$arch"
archive="$out_dir/bloodprobe-v$version-$arch.tar.gz"
epoch=${SOURCE_DATE_EPOCH:-0}

case "$version" in
  ''|*[!0-9A-Za-z.+-]*) printf 'error: version must be a simple semantic version string\n' >&2; exit 2 ;;
esac
case "$arch" in
  linux-amd64) ;;
  *) printf 'error: this package script currently supports linux-amd64 only\n' >&2; exit 2 ;;
esac

if [ ! -x "$binary" ]; then
  printf 'error: executable not found or not executable: %s\n' "$binary" >&2
  exit 2
fi
if [ ! -f "$root/frontend/dist/index.html" ]; then
  printf 'error: frontend/dist/index.html is missing; build the static frontend first\n' >&2
  exit 2
fi
if ! tar --version 2>/dev/null | grep -q 'GNU tar'; then
  printf 'error: deterministic packaging requires GNU tar; run this script in the Ubuntu 24.04 Docker environment\n' >&2
  exit 2
fi

rm -rf "$out_dir/stage"
mkdir -p "$stage/bin" "$stage/share/bloodprobe/frontend" "$stage/config" "$stage/docs/screenshots" "$stage/licenses/frontend"
install -m 0755 "$binary" "$stage/bin/bloodprobe"
cp -R "$root/frontend/dist/." "$stage/share/bloodprobe/frontend/"
install -m 0644 "$root/LICENSE" "$stage/LICENSE"
install -m 0644 "$root/THIRD_PARTY_NOTICES.md" "$stage/THIRD_PARTY_NOTICES.md"
install -m 0644 "$root/licenses/blood-v0.0.23-LICENSE" "$stage/licenses/blood-v0.0.23-LICENSE"
install -m 0644 "$root/licenses/blood-v0.0.23-THIRD-PARTY-NOTICES.md" "$stage/licenses/blood-v0.0.23-THIRD-PARTY-NOTICES.md"
for package in react react-dom lucide-react scheduler; do
  install -m 0644 "$root/licenses/frontend/$package-LICENSE" "$stage/licenses/frontend/$package-LICENSE"
done
install -m 0644 "$root/config/bloodprobe.example.json" "$stage/config/bloodprobe.example.json"
for doc in "$root"/docs/*.md; do
  install -m 0644 "$doc" "$stage/docs/$(basename "$doc")"
done
cp -R "$root/docs/screenshots/." "$stage/docs/screenshots/"

rm -f "$archive" "$archive.sha256"
tar --sort=name --mtime="@$epoch" --owner=0 --group=0 --numeric-owner \
  -cf - -C "$out_dir/stage" "bloodprobe-v$version-$arch" | gzip -n > "$archive"
(
  cd "$out_dir"
  sha256sum "$(basename "$archive")" > "$(basename "$archive").sha256"
  sha256sum -c "$(basename "$archive").sha256"
)
printf 'Created %s\n' "$archive"
du -h "$archive"
cat "$archive.sha256"
