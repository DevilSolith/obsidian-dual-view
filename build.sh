#!/bin/sh
set -eu
cd "$(dirname "$0")"
bundle() {
  esbuild "$1" --bundle --external:obsidian --external:@codemirror/state --external:@codemirror/view --format=cjs --minify-whitespace --legal-comments=none --platform=browser --target=es2022 --outfile="$2"
}

if [ "${1:-}" = "--plugin-only" ]; then
  bundle src/main.ts main.js
  exit 0
fi

out="$PWD/dist"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
src="$stage/obsidian-dual-view"
plugin="$stage/dual-view"
mkdir -p "$src/src" "$src/tests" "$src/screenshots" "$src/demos" "$src/.github/workflows" "$plugin" "$out/dual-view"
cp manifest.json LICENSE versions.json package.json pnpm-lock.yaml README.md README.zh-CN.md "$src/"
cp .github/workflows/build.yml "$src/.github/workflows/"
for demo in scroll locate properties; do
  for lang in en zh; do
    cp "demos/$demo-$lang.gif" "$src/demos/"
  done
done
for page in split properties settings; do
  for lang in en zh; do
    cp "screenshots/$page-$lang.png" "$src/screenshots/"
  done
done
cp manifest.json LICENSE "$plugin/"
esbuild styles.css --legal-comments=none --outfile="$src/styles.css"
cp "$src/styles.css" "$plugin/"
node release.mjs "$src" "$(command -v tsc)"

bundle src/main.ts "$stage/local.js"
bundle "$src/src/main.ts" "$plugin/main.js"
cmp "$stage/local.js" "$plugin/main.js"
(
  cd "$stage"
  zip -Xq dual-view.zip dual-view/main.js dual-view/manifest.json dual-view/styles.css dual-view/LICENSE
  zip -Xqr dual-view-source.zip obsidian-dual-view
)
cp "$plugin/"* "$out/dual-view/"
cp "$stage/dual-view.zip" "$stage/dual-view-source.zip" "$out/"
