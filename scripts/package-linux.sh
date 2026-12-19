#!/usr/bin/env bash
# Builds Linux distribution packages (deb, rpm, AppImage) from the packaged Electron app.
# Usage: bash scripts/package-linux.sh <app-dir> <version> <out-dir>
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="${1:?app dir required}"
VERSION="${2:?version required}"
OUT_DIR="${3:?out dir required}"

APP_DIR="$(cd "$APP_DIR" && pwd)"
mkdir -p "$OUT_DIR"
OUT_DIR="$(cd "$OUT_DIR" && pwd)"
STAGE="$(mktemp -d "$ROOT/.release-stage.XXXXXX")"
trap 'rm -rf "$STAGE"' EXIT

# Shared install root used by the deb and rpm packages.
ROOTFS="$STAGE/rootfs"
mkdir -p "$ROOTFS/opt/queryfern" \
  "$ROOTFS/usr/bin" \
  "$ROOTFS/usr/share/applications" \
  "$ROOTFS/usr/share/icons/hicolor/512x512/apps"
cp -al "$APP_DIR/." "$ROOTFS/opt/queryfern/"
chmod -R a+rX "$ROOTFS"
cp "$ROOT/desktop/icon.png" "$ROOTFS/usr/share/icons/hicolor/512x512/apps/queryfern.png"

cat > "$ROOTFS/usr/bin/queryfern" <<'EOF'
#!/bin/sh
exec /opt/queryfern/queryfern --no-sandbox --disable-gpu --disable-dev-shm-usage --disable-software-rasterizer "$@"
EOF
chmod 0755 "$ROOTFS/usr/bin/queryfern"

cat > "$ROOTFS/usr/share/applications/queryfern.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Version=1.0
Name=Queryfern
GenericName=Keyword research
Comment=Keyword research workspace powered by DataForSEO
Exec=/opt/queryfern/queryfern --no-sandbox --disable-gpu --disable-dev-shm-usage --disable-software-rasterizer %U
Icon=queryfern
Terminal=false
Categories=Office;
StartupNotify=true
StartupWMClass=queryfern
EOF

if command -v desktop-file-validate >/dev/null 2>&1; then
  desktop-file-validate "$ROOTFS/usr/share/applications/queryfern.desktop"
fi

# ------------------------------- DEB --------------------------------------
echo "[package] Building Debian package..."
DEB_ROOT="$STAGE/deb-root"
mkdir -p "$DEB_ROOT/DEBIAN"
cp -al "$ROOTFS/." "$DEB_ROOT/"
INSTALLED_SIZE="$(du -sk "$ROOTFS" | cut -f1)"

cat > "$DEB_ROOT/DEBIAN/control" <<EOF
Package: queryfern
Version: $VERSION
Section: utils
Priority: optional
Architecture: amd64
Installed-Size: $INSTALLED_SIZE
Maintainer: Adam Piotrowski <piotrowskiadam@users.noreply.github.com>
Homepage: https://github.com/piotrowskiadam/queryfern
Depends: libgtk-3-0, libnss3, libgbm1, libxkbcommon0, libxcomposite1, libxdamage1, libxrandr2, libasound2 | libasound2t64
Description: Local keyword research workspace powered by DataForSEO
 Queryfern is a local keyword research workspace powered by the
 DataForSEO API. It provides keyword overview, keyword ideas, live
 SERP overview, bulk keyword comparison, keyword lists with domain
 tracking, and local caching.
EOF

for hook in postinst postrm; do
  cat > "$DEB_ROOT/DEBIAN/$hook" <<'EOF'
#!/bin/sh
set -e
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database -q /usr/share/applications || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -t /usr/share/icons/hicolor || true
fi
exit 0
EOF
  chmod 0755 "$DEB_ROOT/DEBIAN/$hook"
done

DEB_AR="$STAGE/deb-ar"
mkdir -p "$DEB_AR"
printf '2.0\n' > "$DEB_AR/debian-binary"
(cd "$DEB_ROOT/DEBIAN" && tar --owner=0 --group=0 --numeric-owner -czf "$DEB_AR/control.tar.gz" ./control ./postinst ./postrm)
tar --owner=0 --group=0 --numeric-owner -C "$ROOTFS" -cJf "$DEB_AR/data.tar.xz" ./opt ./usr
(cd "$DEB_AR" && ar rcD "$OUT_DIR/queryfern_${VERSION}_amd64.deb" debian-binary control.tar.gz data.tar.xz)

# ------------------------------- RPM --------------------------------------
echo "[package] Building RPM package..."
RPM_TOP="$STAGE/rpm-top"
mkdir -p "$RPM_TOP"/{BUILD,BUILDROOT,RPMS,SOURCES,SPECS,SRPMS}

cat > "$RPM_TOP/SPECS/queryfern.spec" <<EOF
Name: queryfern
Version: $VERSION
Release: 1
Summary: Local keyword research workspace powered by DataForSEO
License: MIT
URL: https://github.com/piotrowskiadam/queryfern
BuildArch: x86_64
AutoReqProv: no
Requires: gtk3, nss, alsa-lib, mesa-libgbm, libxkbcommon, libXcomposite, libXdamage, libXrandr

%description
Queryfern is a local keyword research workspace powered by the DataForSEO API.
It provides keyword overview, keyword ideas, live SERP overview, bulk keyword
comparison, keyword lists with domain tracking, and local caching.

%install
rm -rf %{buildroot}
mkdir -p %{buildroot}
cp -a "$ROOTFS"/. %{buildroot}/

%files
/opt/queryfern
/usr/bin/queryfern
/usr/share/applications/queryfern.desktop
/usr/share/icons/hicolor/512x512/apps/queryfern.png

%post
update-desktop-database -q /usr/share/applications 2>/dev/null || :
gtk-update-icon-cache -q -t /usr/share/icons/hicolor 2>/dev/null || :

%postun
update-desktop-database -q /usr/share/applications 2>/dev/null || :
gtk-update-icon-cache -q -t /usr/share/icons/hicolor 2>/dev/null || :
EOF

rpmbuild --define "_topdir $RPM_TOP" \
  --define "_rpmdir $STAGE/rpm-out" \
  --define "debug_package %{nil}" \
  -bb "$RPM_TOP/SPECS/queryfern.spec" >/dev/null
cp "$STAGE/rpm-out/x86_64/queryfern-${VERSION}-1.x86_64.rpm" "$OUT_DIR/"

# ----------------------------- AppImage -----------------------------------
echo "[package] Building AppImage..."
APPDIR="$STAGE/Queryfern.AppDir"
mkdir -p "$APPDIR/usr/lib/queryfern" \
  "$APPDIR/usr/bin" \
  "$APPDIR/usr/share/applications" \
  "$APPDIR/usr/share/icons/hicolor/512x512/apps"
cp -al "$APP_DIR/." "$APPDIR/usr/lib/queryfern/"
chmod -R a+rX "$APPDIR"
cp "$ROOT/desktop/icon.png" "$APPDIR/queryfern.png"
cp "$ROOT/desktop/icon.png" "$APPDIR/.DirIcon"
cp "$ROOT/desktop/icon.png" "$APPDIR/usr/share/icons/hicolor/512x512/apps/queryfern.png"

cat > "$APPDIR/queryfern.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Queryfern
GenericName=Keyword research
Comment=Keyword research workspace powered by DataForSEO
Exec=queryfern %U
Icon=queryfern
Terminal=false
Categories=Office;
StartupNotify=true
StartupWMClass=queryfern
EOF
cp "$APPDIR/queryfern.desktop" "$APPDIR/usr/share/applications/queryfern.desktop"

cat > "$APPDIR/usr/bin/queryfern" <<'EOF'
#!/bin/sh
HERE="$(dirname "$(readlink -f "$0")")"
exec "$HERE/../lib/queryfern/queryfern" --no-sandbox --disable-gpu --disable-dev-shm-usage --disable-software-rasterizer "$@"
EOF
chmod 0755 "$APPDIR/usr/bin/queryfern"

cat > "$APPDIR/AppRun" <<'EOF'
#!/bin/sh
HERE="$(dirname "$(readlink -f "$0")")"
export PATH="$HERE/usr/bin:$PATH"
export XDG_DATA_DIRS="$HERE/usr/share:${XDG_DATA_DIRS:-/usr/local/share:/usr/share}"
exec "$HERE/usr/bin/queryfern" "$@"
EOF
chmod 0755 "$APPDIR/AppRun"

APPIMAGETOOL="$STAGE/appimagetool"
curl -fsSL -o "$APPIMAGETOOL" \
  https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage
chmod +x "$APPIMAGETOOL"

ARCH=x86_64 "$APPIMAGETOOL" --appimage-extract-and-run \
  "$APPDIR" "$OUT_DIR/queryfern-${VERSION}-x86_64.AppImage"

echo "[package] Linux packages built in $OUT_DIR"
