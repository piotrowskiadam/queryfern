#!/usr/bin/env bash
# Creates a timestamped backup of the Queryfern Agency Docker Compose deployment on the host.
# Usage (from the folder with docker-compose.yml and .env): ./agency-backup.sh
# Env overrides: QUERYFERN_COMPOSE_FILE (default docker-compose.yml), QUERYFERN_SERVICE (default app),
#                QUERYFERN_BACKUP_DIR (default ./backups).
set -euo pipefail

COMPOSE_FILE="${QUERYFERN_COMPOSE_FILE:-docker-compose.yml}"
SERVICE="${QUERYFERN_SERVICE:-app}"
BACKUP_DIR="${QUERYFERN_BACKUP_DIR:-./backups}"

if ! command -v docker >/dev/null 2>&1; then
  echo "docker is required" >&2
  exit 1
fi
if [ ! -f "$COMPOSE_FILE" ]; then
  echo "Compose file not found: $COMPOSE_FILE (run this script from your Queryfern compose folder or set QUERYFERN_COMPOSE_FILE)" >&2
  exit 1
fi

compose() { docker compose -f "$COMPOSE_FILE" "$@"; }

CID="$(compose ps -q "$SERVICE" 2>/dev/null | head -n 1 || true)"
if [ -z "$CID" ] || [ "$(docker inspect -f '{{.State.Running}}' "$CID" 2>/dev/null || echo false)" != "true" ]; then
  echo "Service '$SERVICE' is not running in $COMPOSE_FILE. Start it with: docker compose up -d" >&2
  exit 1
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
CONTAINER_TMP="/tmp/queryfern-backup-$STAMP"
HOST_TMP="$(mktemp -d)"
cleanup() {
  rm -rf "$HOST_TMP"
  docker exec "$CID" rm -rf "$CONTAINER_TMP" >/dev/null 2>&1 || true
}
trap cleanup EXIT

mkdir -p "$BACKUP_DIR"
echo "Creating online SQLite backup inside the app container..."
compose exec -T "$SERVICE" node dist-server/cli.mjs backup "$CONTAINER_TMP"
docker cp "$CID:$CONTAINER_TMP/." "$HOST_TMP/"
if [ ! -f "$HOST_TMP/agency.sqlite" ]; then
  echo "Backup did not produce agency.sqlite; aborting archive creation." >&2
  exit 1
fi

ARCHIVE="$BACKUP_DIR/queryfern-agency-$STAMP.tar.gz"
tar -C "$HOST_TMP" -czf "$ARCHIVE" .
chmod 600 "$ARCHIVE" 2>/dev/null || true
echo "Backup saved: $ARCHIVE"
echo "Keep QUERYFERN_ENCRYPTION_KEY and your .env separately — backups do not include them."
