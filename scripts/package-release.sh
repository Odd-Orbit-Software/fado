#!/bin/sh
# Makes the files of a release that a person needs to run a site from the released images,
# with no source code: the files of Compose, the example of .env and the documents.
#
#   package-release.sh VERSION OUT_DIR [IMAGE]
#
# IMAGE is the name of the app image in the registry, with no tag.
set -eu

version="$1"
out="$2"
image="${3:-ghcr.io/odd-orbit-software/fado}"
root="$(cd "$(dirname "$0")/.." && pwd)"
name="family-site-$version"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

mkdir -p "$out" "$work/$name/deploy" "$work/$name/docs"
cp "$root/.env.example" "$work/$name/"
# This folder has no source code, so Compose has nothing to build.
grep -v '^    build: ' "$root/compose.yaml" > "$work/$name/compose.yaml"
cp "$root/deploy/Caddyfile" "$root"/deploy/compose.*.yaml "$work/$name/deploy/"
cp "$root/docs/install.md" "$root/docs/backup.md" "$work/$name/docs/"

# A site from this folder stays on this version until the person changes the two lines in .env.
{
  printf '\n# --- The version -------------------------------------------------------------\n\n'
  printf '# The images of this release. To update, see docs/install.md.\n'
  printf 'APP_IMAGE=%s:%s\n' "$image" "$version"
  printf 'BACKUP_IMAGE=%s-backup:%s\n' "$image" "$version"
} >> "$work/$name/.env.example"

tar -czf "$out/$name.tar.gz" -C "$work" "$name"
(cd "$out" && sha256sum "$name.tar.gz" > SHA256SUMS)
echo "Made $out/$name.tar.gz"
