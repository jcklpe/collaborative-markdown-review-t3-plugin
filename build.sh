#!/usr/bin/env bash
set -euo pipefail
plugin_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
version="${1:?Usage: bash build.sh T3_VERSION}"
version="${version#v}"
command -v vp >/dev/null || { printf 'Install Vite+ (vp) before building.\n' >&2; exit 1; }
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT

git clone --quiet --depth 1 --branch "v$version" https://github.com/pingdotgg/t3code.git "$scratch/source"
bash "$plugin_dir/apply.sh" "$scratch/source"
(cd "$scratch/source" && vp install)
(cd "$scratch/source/apps/web" && vp build)
test -f "$scratch/source/apps/web/dist/index.html"
output="$(mktemp -d "$plugin_dir/dist.XXXXXX")"
cp -R "$scratch/source/apps/web/dist/." "$output/"
printf 'Select this folder in T3 Code under View → Use Custom Frontend: %s\n' "$output"
