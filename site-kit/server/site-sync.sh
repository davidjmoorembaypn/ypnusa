#!/bin/bash
# Fetches the setup kit from this site's private bucket and installs it when it changed.
# Runs on first boot and then every 10 minutes, so fixes reach the server without anyone
# sending it a command. Only someone who can write to the bucket can change the kit.
set -euo pipefail
main() {
  exec 9>/run/site-sync.lock
  flock -n 9 || exit 0
  # shellcheck source=/dev/null
  . /etc/site/source.env
  local want have=""
  # Not local: the clean-up below runs after this function has ended.
  work="$(mktemp -d /var/tmp/site-sync-XXXXXX)"
  trap 'rm -rf "$work"' EXIT
  aws s3 cp --only-show-errors --region "$SITE_REGION" "s3://$SITE_BUCKET/kit/kit.tar.sha256" "$work/sum"
  want="$(tr -dc '0-9a-f' < "$work/sum")"
  [ "${#want}" -eq 64 ] || { echo "kit checksum is not readable"; exit 1; }
  [ -f /opt/site/kit.sha256 ] && have="$(cat /opt/site/kit.sha256)"
  [ "$want" != "$have" ] || exit 0
  aws s3 cp --only-show-errors --region "$SITE_REGION" "s3://$SITE_BUCKET/kit/kit.tar" "$work/kit.tar"
  echo "$want  $work/kit.tar" | sha256sum -c --quiet -
  tar -xf "$work/kit.tar" -C "$work" --no-same-owner
  install -d -m 755 /opt/site
  rm -rf /opt/site/kit.old
  [ -d /opt/site/kit ] && mv /opt/site/kit /opt/site/kit.old
  mv "$work/kit" /opt/site/kit
  chown -R root:root /opt/site/kit
  if bash /opt/site/kit/server/install.sh > /var/log/site-kit-install.log 2>&1; then
    echo "$want" > /opt/site/kit.sha256
    echo "kit installed"
  else
    # The kit prints no private values, so its log can go where Claude can read it.
    aws s3 cp --only-show-errors --region "$SITE_REGION" /var/log/site-kit-install.log "s3://$SITE_BUCKET/status/install-failed.log" || true
    echo "kit install FAILED; it is tried again in 10 minutes" >&2
    tail -n 20 /var/log/site-kit-install.log >&2
    exit 1
  fi
}
main "$@"
exit
