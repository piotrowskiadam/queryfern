#!/usr/bin/env bash
# Installs the packaged Queryfern desktop app for the current user (GNOME app grid + Desktop shortcut).
# Run "npm run desktop:install" from the project root instead of calling this directly.
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PACKAGED_DIR="$PROJECT_DIR/release/Queryfern-linux-x64"
APP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/queryfern-app"
BIN="$APP_DIR/queryfern"
APPS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
ICON_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/512x512/apps"
DESKTOP_FILE="$APPS_DIR/queryfern.desktop"
DESKTOP_SHORTCUT="$HOME/Desktop/queryfern.desktop"
DATA_DIR="${QUERYFERN_DESKTOP_DATA_DIR:-$PROJECT_DIR/.data}"
ENV_FILE="${QUERYFERN_DESKTOP_ENV_FILE:-$PROJECT_DIR/.env}"

if [ ! -x "$PACKAGED_DIR/queryfern" ]; then
  echo "Packaged app not found at $PACKAGED_DIR/queryfern. Run: npm run desktop:package" >&2
  exit 1
fi

mkdir -p "$APPS_DIR" "$ICON_DIR" "$(dirname "$APP_DIR")" "$HOME/Desktop"
rm -rf "$APP_DIR"
cp -a "$PACKAGED_DIR" "$APP_DIR"
chmod +x "$BIN"
cp "$PROJECT_DIR/desktop/icon.png" "$ICON_DIR/queryfern.png"

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Queryfern
GenericName=Keyword research
Comment=Keyword research workspace powered by DataForSEO
Exec=env QUERYFERN_DATA_DIR=$DATA_DIR QUERYFERN_ENV_FILE=$ENV_FILE "$BIN" --no-sandbox --disable-gpu --disable-dev-shm-usage --disable-software-rasterizer %U
Icon=queryfern
Terminal=false
Categories=Office;
StartupNotify=true
StartupWMClass=queryfern
EOF

chmod 644 "$DESKTOP_FILE"
cp "$DESKTOP_FILE" "$DESKTOP_SHORTCUT"
chmod +x "$DESKTOP_SHORTCUT"
# Mark the desktop shortcut as trusted for GNOME's Desktop Icons extension when available.
gio set "$DESKTOP_SHORTCUT" metadata::trusted true >/dev/null 2>&1 || true

update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
gtk-update-icon-cache -f -t "${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor" >/dev/null 2>&1 || true

echo "Queryfern desktop app installed."
echo "  App:            $APP_DIR"
echo "  App grid entry: $DESKTOP_FILE"
echo "  Desktop icon:   $DESKTOP_SHORTCUT"
echo "  Shared data:    $DATA_DIR"
echo "  Credentials:    $ENV_FILE"
echo "Launch it from GNOME Activities (search \"Queryfern\") or double-click the desktop icon."
