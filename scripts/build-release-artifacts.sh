#!/usr/bin/env bash
# Builds the downloadable release packages into release-artifacts/.
# Usage: bash scripts/build-release-artifacts.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

VERSION="$(node -p "require('./package.json').version")"
OUT="$ROOT/release-artifacts"
STAGE="$(mktemp -d "$ROOT/.release-stage.XXXXXX")"
trap 'rm -rf "$STAGE"' EXIT

rm -rf "$OUT"
mkdir -p "$OUT"

# Build the frontend, desktop server bundle, and packaged Linux desktop app.
npm run desktop:package

# 1. Self-contained web/API server (no node_modules required at runtime).
WEB_DIR="$STAGE/queryfern-$VERSION-web"
mkdir -p "$WEB_DIR"
npx --no-install esbuild server/index.ts --bundle --platform=node --format=cjs --outfile="$WEB_DIR/server.cjs"
cp -a dist "$WEB_DIR/dist"
cp .env.example LICENSE "$WEB_DIR/"
cat > "$WEB_DIR/package.json" <<EOF
{
  "name": "queryfern-web",
  "version": "$VERSION",
  "private": true,
  "scripts": {
    "start": "node server.cjs"
  }
}
EOF
cat > "$WEB_DIR/README.txt" <<EOF
Queryfern $VERSION — self-contained web/API server

Requires Node.js 22+ (no npm install needed).

1. Copy .env.example to .env and add your DataForSEO API credentials
   (or add a key in Settings after launch).
2. Start the server from this folder:
     node server.cjs
3. Open http://localhost:8787 (override the port with PORT in .env).

The server serves the bundled frontend and stores cache, lists, and settings
in ./.data. Never commit .env or .data.
EOF
tar -C "$STAGE" -czf "$OUT/queryfern-$VERSION-web.tar.gz" "queryfern-$VERSION-web"

# 2. Linux x64 desktop app (packaged Electron build).
DESKTOP_DIR="$STAGE/queryfern-$VERSION-linux-x64"
cp -al "$ROOT/release/Queryfern-linux-x64" "$DESKTOP_DIR"
cat > "$DESKTOP_DIR/README.txt" <<EOF
Queryfern $VERSION — Linux x64 desktop app

Requires a Linux x64 desktop with GTK libraries (Electron 45).

Run from the extracted folder:
  ./queryfern --no-sandbox --disable-gpu --disable-dev-shm-usage --disable-software-rasterizer

The app starts its own local Queryfern server on http://127.0.0.1:8787
(or the next free port) and opens the workspace in its own window.

Connect your DataForSEO API key in Settings, or point the app at an .env file with:
  QUERYFERN_ENV_FILE=/path/to/.env ./queryfern --no-sandbox --disable-gpu --disable-dev-shm-usage --disable-software-rasterizer

Cache, lists, and settings live in Electron's user data directory unless
QUERYFERN_DATA_DIR is set.
EOF
tar -C "$STAGE" -czf "$OUT/queryfern-$VERSION-linux-x64.tar.gz" "queryfern-$VERSION-linux-x64"

# 3. Linux distribution packages (deb, rpm, AppImage).
bash scripts/package-linux.sh "$ROOT/release/Queryfern-linux-x64" "$VERSION" "$OUT"

# 4. Source snapshot (tracked files only, no node_modules/.env/.data/build output).
git archive --format=zip --prefix="queryfern-$VERSION/" -o "$OUT/queryfern-$VERSION-source.zip" HEAD

echo "[release] Built artifacts in $OUT:"
ls -lh "$OUT"
