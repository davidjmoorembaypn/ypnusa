#!/bin/bash
# Pull app secrets from SSM Parameter Store (/ypnusa/<NAME>, us-east-2) into
# /etc/ypnusa/app.env and restart the app only when something changed.
# Installed on the server as /usr/local/sbin/ypnusa-load-secrets. Never prints values.
# scripts/aws-auto-update.sh runs it every 10 minutes, so saving a value in
# Parameter Store is enough; running it by hand still works.
# If the app does not come back healthy, the previous settings are put back and the
# same values are not tried again until something in Parameter Store changes.
# The instance role needs ssm:GetParameter (+ kms:Decrypt) on /ypnusa/*.
# The YPNUSA_LS_* variables exist only for the test suite.
set -euo pipefail
ENV="${YPNUSA_LS_ENV:-/etc/ypnusa/app.env}"
REGION=us-east-2
STATE_DIR="${YPNUSA_LS_STATE_DIR:-/var/lib/ypnusa-auto-update}"
HEALTH_URL="${YPNUSA_LS_HEALTH_URL:-http://127.0.0.1:3000/api/health}"
TRIES="${YPNUSA_LS_TRIES:-45}"
REJECTED="$STATE_DIR/rejected-settings"

umask 077
mkdir -p "$STATE_DIR"
exec 8>"$STATE_DIR/load-secrets.lock"
flock -n 8 || { echo "another settings load is running; skipped"; exit 0; }

new="$(mktemp)"; trap 'rm -f "$new" "$new.next"' EXIT
cat "$ENV" > "$new"
updated=""

get() { aws ssm get-parameter --region "$REGION" --with-decryption --name "/ypnusa/$1" --query Parameter.Value --output text 2>/dev/null; }
current() { grep -E "^$1=" "$new" | head -1 | cut -d= -f2- || true; }
emails() { printf '%s' "$1" | tr -d "\"' \r" | tr 'A-Z,' 'a-z\n' | grep -E '^[^@]+@[^@]+\.[^@]+$' || true; }

for name in ANTHROPIC_API_KEY GEMINI_API_KEY AI_PROVIDER STRIPE_WEBHOOK_SECRET STRIPE_SECRET_KEY RESEND_API_KEY TWILIO_ACCOUNT_SID TWILIO_AUTH_TOKEN TWILIO_FROM_NUMBER \
  NEXT_PUBLIC_GA_ID GA_MEASUREMENT_API_SECRET GOOGLE_ADS_UPLOAD_PASSWORD GOOGLE_OAUTH_CLIENT_ID GOOGLE_OAUTH_CLIENT_SECRET \
  CEREBRO_PHONE_PEPPER_V1 CEREBRO_PHONE_PEPPER_V2 CEREBRO_DISPATCH_SIGNING_KEY ADMIN_EMAILS; do
  # The Resend key and the Twilio token were first saved under other spellings; accept either.
  val="$(get "$name" || true)"
  if [ -z "$val" ] && [ "$name" = RESEND_API_KEY ]; then val="$(get RESEND_API_Key || true)"; fi
  if [ -z "$val" ] && [ "$name" = TWILIO_AUTH_TOKEN ]; then val="$(get twilio_AUTH_TOKEN || true)"; fi
  if [ -z "$val" ] || [ "$val" = "None" ]; then
    echo "$name: not in Parameter Store (skipped)"
    continue
  fi
  case "$val" in *$'\n'*) echo "$name: has a line break; skipped"; continue ;; esac
  cur="$(current "$name")"
  if [ "$name" = ADMIN_EMAILS ]; then
    # Adds to the owner list and never removes, so a short list can't lock anyone out.
    # To remove an address, edit app.env on the server and Parameter Store.
    have="$(emails "$cur")"; add="$(emails "$val" | { grep -vxF -f <(printf '%s\n' "${have:-#none}") || true; })"
    if [ -z "$add" ]; then echo "$name: unchanged"; continue; fi
    val="$(printf '%s\n%s\n' "$have" "$add" | grep . | awk '!s[$0]++' | paste -sd, -)"
  fi
  if [ "$cur" = "$val" ]; then echo "$name: unchanged"; continue; fi
  grep -v -E "^$name=" "$new" > "$new.next" || true
  [ -z "$(tail -c1 "$new.next")" ] || echo >> "$new.next"
  printf '%s=%s\n' "$name" "$val" >> "$new.next"
  cat "$new.next" > "$new"
  updated="$updated $name"
done

chmod 600 "$ENV"
[ -n "$updated" ] || exit 0

sum="$(sha256sum < "$new" | cut -d' ' -f1)"
if [ "$(cat "$REJECTED" 2>/dev/null || true)" = "$sum" ]; then
  echo "settings not loaded: these values failed the health check before (${updated# })"
  exit 0
fi

healthy() {
  local _
  for _ in $(seq 1 "$TRIES"); do
    sleep 2
    # Kept in a variable first: with pipefail, grep -q closing the pipe early can look like a failure.
    if [[ "$(curl -fsS --max-time 8 "$HEALTH_URL" 2>/dev/null || true)" == *'"ok":true'* ]]; then return 0; fi
  done
  return 1
}

cat "$ENV" > "$ENV.before-load"
cat "$new" > "$ENV"
systemctl restart ypnusa || true
if healthy; then
  rm -f "$REJECTED"
  for name in $updated; do echo "$name: updated"; done
  echo "app restarted"
  exit 0
fi
cat "$ENV.before-load" > "$ENV"
echo "$sum" > "$REJECTED"
systemctl restart ypnusa || true
if healthy; then
  echo "SETTINGS ROLLED BACK: the app was not healthy with new values for:$updated" >&2
else
  echo "SETTINGS ROLLED BACK, but the app is still not healthy: check it now" >&2
fi
exit 1
