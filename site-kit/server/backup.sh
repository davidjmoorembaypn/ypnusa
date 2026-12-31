#!/bin/bash
# Copies the site's data folder to /var/backups/site and to the private bucket.
set -euo pipefail
KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=/dev/null
. "${SITE_CONF:-$KIT/site.conf}"
DATA="${SITE_DATA:-/var/lib/site}"
OUT="${SITE_BACKUPS:-/var/backups/site}"
STATE="${SITE_STATE:-/var/lib/site-kit}"
if [ -z "$(ls -A "$DATA" 2>/dev/null)" ]; then echo "no data yet"; exit 0; fi
umask 077
f="$OUT/data-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
trap 'rm -f "$f.part"' EXIT
rc=0
tar -czf "$f.part" -C "$DATA" . || rc=$?
# 1 only means a file changed while it was read, which is normal on a live site.
[ "$rc" -le 1 ] || exit "$rc"
gzip -t "$f.part"
mv "$f.part" "$f"
find "$OUT" -name 'data-*.tar.gz' -type f -mtime +3 -delete
aws s3 cp --only-show-errors --region "$SITE_REGION" "$f" "s3://$SITE_BUCKET/backups/$(basename "$f")"
date -u +%FT%TZ > "$STATE/last-backup"
echo "backup saved"
