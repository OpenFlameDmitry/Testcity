#!/usr/bin/env bash
# Собирает игру в папку docs/ — её раздаёт GitHub Pages.
# Нужны: Rust с целью wasm32, wasm-bindgen-cli той же версии, что в core/Cargo.toml, и Node.js.
set -euo pipefail
cd "$(dirname "$0")/.."

TARGET=wasm32-unknown-unknown
if command -v rustup >/dev/null 2>&1 && rustup target list --installed | grep -q "$TARGET"; then
  CARGO=cargo
elif command -v cargo-1.97 >/dev/null 2>&1; then
  # Rust из пакетов Ubuntu: apt install cargo-1.97 libstd-rust-1.97-dev-wasm32 lld
  CARGO=cargo-1.97
  export RUSTC="$(command -v rustc-1.97)"
else
  echo "Не найдена цель $TARGET. Выполните: rustup target add $TARGET" >&2
  exit 1
fi

[ -d node_modules ] || npm ci

"$CARGO" build --release --target "$TARGET" --target-dir target/wasm -p testcity-core
wasm-bindgen "target/wasm/$TARGET/release/testcity_core.wasm" \
  --target web --no-typescript --remove-name-section --remove-producers-section \
  --out-dir web/pkg

# Номер сборки меняется вместе с исходниками, чтобы браузер не показывал старую версию.
BUILD=$(find core/src web/src web/public web/index.html web/style.css -type f | LC_ALL=C sort | xargs cat | sha1sum | cut -c1-7)

rm -rf docs
mkdir -p docs
cp web/public/* docs/
cp web/style.css web/pkg/testcity_core_bg.wasm docs/
sed "s/__BUILD__/$BUILD/g" web/index.html > docs/index.html
node_modules/.bin/esbuild web/src/main.js --bundle --format=esm --minify --target=es2020 \
  --define:__BUILD__="\"$BUILD\"" --legal-comments=eof --log-level=warning --outfile=docs/game.js
touch docs/.nojekyll

echo "Готово: docs/ (сборка $BUILD)"
