#!/usr/bin/env bash
# Builds unsigned (ad-hoc signed) macOS DMG and ZIP packages for arm64 and x64.
# Runs on macOS (uses sips/iconutil, codesign, ditto, hdiutil).
# Usage: bash scripts/package-macos.sh [version] [out-dir]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

VERSION="${1:-$(node -p "require('./package.json').version")}"
OUT_DIR="${2:-release-artifacts}"
mkdir -p "$OUT_DIR"
OUT_DIR="$(cd "$OUT_DIR" && pwd)"

# Generate a full .icns from the PNG icon using macOS tools.
if command -v iconutil >/dev/null 2>&1 && command -v sips >/dev/null 2>&1; then
  ICONSET_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/queryfern-iconset.XXXXXX")"
  ICONSET="$ICONSET_ROOT/Queryfern.iconset"
  mkdir -p "$ICONSET"
  sips -z 16 16 desktop/icon.png --out "$ICONSET/icon_16x16.png" >/dev/null
  sips -z 32 32 desktop/icon.png --out "$ICONSET/icon_16x16@2x.png" >/dev/null
  sips -z 32 32 desktop/icon.png --out "$ICONSET/icon_32x32.png" >/dev/null
  sips -z 64 64 desktop/icon.png --out "$ICONSET/icon_32x32@2x.png" >/dev/null
  sips -z 128 128 desktop/icon.png --out "$ICONSET/icon_128x128.png" >/dev/null
  sips -z 256 256 desktop/icon.png --out "$ICONSET/icon_128x128@2x.png" >/dev/null
  sips -z 256 256 desktop/icon.png --out "$ICONSET/icon_256x256.png" >/dev/null
  sips -z 512 512 desktop/icon.png --out "$ICONSET/icon_256x256@2x.png" >/dev/null
  sips -z 512 512 desktop/icon.png --out "$ICONSET/icon_512x512.png" >/dev/null
  cp desktop/icon.png "$ICONSET/icon_512x512@2x.png"
  iconutil -c icns "$ICONSET" -o desktop/icon.icns
  rm -rf "$ICONSET_ROOT"
fi

if [ ! -f desktop/icon.icns ]; then
  echo "[package] Missing desktop/icon.icns and iconutil is unavailable." >&2
  exit 1
fi

npm run desktop:prepare

for arch in arm64 x64; do
  echo "[package] Building macOS $arch app..."
  node desktop/package.mjs darwin "$arch"

  APP_DIR="$ROOT/release/Queryfern-darwin-$arch"
  APP="$APP_DIR/Queryfern.app"
  if [ ! -d "$APP" ]; then
    echo "[package] Missing packaged app: $APP" >&2
    exit 1
  fi

  # Ad-hoc sign every nested binary so the unsigned build launches on Apple Silicon.
  xattr -cr "$APP" 2>/dev/null || true
  codesign --force --deep --sign - "$APP"
  codesign --verify --deep --strict "$APP"

  ZIP="$OUT_DIR/queryfern-$VERSION-macos-$arch.zip"
  rm -f "$ZIP"
  ditto -c -k --sequesterRsrc --keepParent "$APP" "$ZIP"

  DMG="$OUT_DIR/Queryfern-$VERSION-macos-$arch.dmg"
  rm -f "$DMG"
  DMG_STAGE="$(mktemp -d "$ROOT/.release-stage.dmg.XXXXXX")"
  cp -R "$APP" "$DMG_STAGE/Queryfern.app"
  ln -s /Applications "$DMG_STAGE/Applications"
  cat > "$DMG_STAGE/README.txt" <<EOF
Queryfern $VERSION for macOS ($arch)

1. Drag Queryfern.app to Applications.
2. Connect your DataForSEO API key in Settings. App data and cache live in
   ~/Library/Application Support/Queryfern.

This build is not notarized by Apple. On first launch macOS may block it:
- Right-click (Control-click) Queryfern.app and choose Open, then Open again.
- If macOS reports the app is damaged, run:
    xattr -dr com.apple.quarantine /Applications/Queryfern.app
EOF
  hdiutil create -volname "Queryfern" -srcfolder "$DMG_STAGE" -ov -format UDZO "$DMG" >/dev/null
  rm -rf "$DMG_STAGE"
done

echo "[package] macOS packages built in $OUT_DIR:"
ls -lh "$OUT_DIR"/Queryfern-*-macos-*.dmg "$OUT_DIR"/queryfern-*-macos-*.zip
