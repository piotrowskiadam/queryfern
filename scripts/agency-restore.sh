#!/usr/bin/env bash
# Restores a Queryfern Agency backup (.tar.gz from agency-backup.sh or a raw agency.sqlite) into the Docker Compose volume.
# Usage (from the folder with docker-compose.yml and .env):
#   ./agency-restore.sh backups/queryfern-agency-<timestamp>.tar.gz
#   ./agency-restore.sh backups/queryfern-agency-<timestamp>.tar.gz --yes
# Env overrides: QUERYFERN_COMPOSE_FILE (default docker-compose.yml), QUERYFERN_SERVICE (default app).
set -euo pipefail

usage() {
  echo "Usage: $0 <backup.tar.gz|agency.sqlite> [--yes]" >&2
  exit 1
}

[ $# -ge 1 ] || usage
BACKUP_PATH="$1"
shift || true
ASSUME_YES=0
for arg in "$@"; do
  case "$arg" in
    --yes|-y) ASSUME_YES=1 ;;
    *) usage ;;
  esac
done

COMPOSE_FILE="${QUERYFERN_COMPOSE_FILE:-docker-compose.yml}"
SERVICE="${QUERYFERN_SERVICE:-app}"

if ! command -v docker >/dev/null 2>&1; then
  echo "docker is required" >&2
  exit 1
fi
if [ ! -f "$COMPOSE_FILE" ]; then
  echo "Compose file not found: $COMPOSE_FILE" >&2
  exit 1
fi
if [ ! -f "$BACKUP_PATH" ]; then
  echo "Backup file not found: $BACKUP_PATH" >&2
  exit 1
fi

HOST_TMP="$(mktemp -d)"
cleanup() { rm -rf "$HOST_TMP"; }
trap cleanup EXIT

case "$BACKUP_PATH" in
  *.tar.gz|*.tgz)
    tar -xzf "$BACKUP_PATH" -C "$HOST_TMP"
    ;;
  *)
    cp "$BACKUP_PATH" "$HOST_TMP/agency.sqlite"
    ;;
esac
if [ ! -f "$HOST_TMP/agency.sqlite" ]; then
  echo "The backup does not contain agency.sqlite." >&2
  exit 1
fi
SQLITE_FILE="$(cd "$HOST_TMP" && pwd)/agency.sqlite"

echo "WARNING: restoring will replace the Agency database in the queryfern-data volume."
echo "Backup: $BACKUP_PATH"
if [ "$ASSUME_YES" != "1" ]; then
  printf "Type 'restore' to continue: "
  read -r answer
  if [ "$answer" != "restore" ]; then
    echo "Aborted."
    exit 1
  fi
fi

compose() { docker compose -f "$COMPOSE_FILE" "$@"; }

echo "Stopping app service..."
compose stop "$SERVICE" >/dev/null || true

echo "Restoring database (CLI validates the SQLite file and keeps the previous DB as a .before-restore backup)..."
compose run --rm --no-deps -T \
  -v "$SQLITE_FILE:/restore/agency.sqlite:ro" \
  "$SERVICE" node dist-server/cli.mjs restore /restore/agency.sqlite --yes

echo "Starting compose stack..."
compose up -d >/dev/null

echo "Restore complete. Verify logs and health:"
echo "  docker compose logs -f $SERVICE"
echo "  curl -fsS \"\$(grep '^QUERYFERN_PUBLIC_URL=' .env | cut -d= -f2-)/api/health\""
