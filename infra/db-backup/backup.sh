#!/bin/sh
# Dumps DATABASE_URL (custom format) and streams it to R2 under
# $BACKUP_PREFIX/<UTC timestamp>.dump. Exits non-zero on any failure, so a
# failed run shows as failed in Railway. Old dumps are removed by the bucket's
# lifecycle rule, not here.
set -eu

: "${DATABASE_URL:?}" "${R2_ACCOUNT_ID:?}" "${R2_ACCESS_KEY_ID:?}" "${R2_SECRET_ACCESS_KEY:?}" "${R2_BUCKET:?}"
PREFIX="${BACKUP_PREFIX:-db-backups/prod}"
STAMP=$(date -u +%Y-%m-%dT%H%M%SZ)
TARGET="r2:${R2_BUCKET}/${PREFIX}/${STAMP}.dump"

export RCLONE_CONFIG_R2_TYPE=s3
export RCLONE_CONFIG_R2_PROVIDER=Cloudflare
export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
export RCLONE_CONFIG_R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true

echo "backup: dumping to ${PREFIX}/${STAMP}.dump"
# pipefail isn't in POSIX sh: dump to a temp file first so a pg_dump failure
# can't upload a truncated file as if it were good.
pg_dump "$DATABASE_URL" -Fc --no-owner --no-acl -f /tmp/backup.dump
SIZE=$(wc -c < /tmp/backup.dump)
rclone copyto /tmp/backup.dump "$TARGET" --s3-no-check-bucket
rm -f /tmp/backup.dump
echo "backup: done, ${SIZE} bytes"
