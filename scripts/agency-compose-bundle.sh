#!/usr/bin/env bash
# Builds the self-contained Docker Compose deployment bundle for Queryfern Agency releases.
# Usage: bash scripts/agency-compose-bundle.sh [version] [output-dir]
# Output: <output-dir>/queryfern-agency-<version>-compose.tar.gz (default output: release-artifacts/)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-$(node -p "require('$ROOT/package.json').version")}"
OUT_DIR="${2:-$ROOT/release-artifacts}"
mkdir -p "$OUT_DIR"

STAGE="$(mktemp -d "$ROOT/.release-stage.XXXXXX")"
trap 'rm -rf "$STAGE"' EXIT

BUNDLE_NAME="queryfern-agency-$VERSION"
BUNDLE_DIR="$STAGE/$BUNDLE_NAME"
mkdir -p "$BUNDLE_DIR"
chmod 755 "$BUNDLE_DIR"

cp "$ROOT/docker/docker-compose.yml" "$BUNDLE_DIR/docker-compose.yml"
cp "$ROOT/docker/docker-compose.self-proxy.yml" "$BUNDLE_DIR/docker-compose.self-proxy.yml"
cp "$ROOT/docker/Caddyfile" "$BUNDLE_DIR/Caddyfile"
cp "$ROOT/docker/.env.example" "$BUNDLE_DIR/.env.example"
cp "$ROOT/docker/README.md" "$BUNDLE_DIR/README.md"
cp "$ROOT/scripts/agency-backup.sh" "$BUNDLE_DIR/agency-backup.sh"
cp "$ROOT/scripts/agency-restore.sh" "$BUNDLE_DIR/agency-restore.sh"
chmod 644 "$BUNDLE_DIR/docker-compose.yml" "$BUNDLE_DIR/docker-compose.self-proxy.yml" "$BUNDLE_DIR/Caddyfile" "$BUNDLE_DIR/.env.example" "$BUNDLE_DIR/README.md"
chmod 755 "$BUNDLE_DIR/agency-backup.sh" "$BUNDLE_DIR/agency-restore.sh"

cat >> "$BUNDLE_DIR/README.md" <<EOF

---

**Bundle version:** \`$VERSION\` (released image: \`ghcr.io/piotrowskiadam/queryfern-agency:$VERSION\`; the compose file defaults to \`latest\`, pin \`QUERYFERN_VERSION=$VERSION\` in \`.env\` for this exact build).
EOF

tar -C "$STAGE" -czf "$OUT_DIR/$BUNDLE_NAME-compose.tar.gz" "$BUNDLE_NAME"
echo "[agency-compose-bundle] Built $OUT_DIR/$BUNDLE_NAME-compose.tar.gz"
ls -lh "$OUT_DIR/$BUNDLE_NAME-compose.tar.gz"
