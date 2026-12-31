#!/usr/bin/env bash
# Run as root on the server, once DNS for both names points at it. Makes store.ypnus.com and aipropertyinvest.ypnus.com
# forward to https://ypnus.com/. Adds ONE new Apache file; touches no existing one.
# Undo: rm /etc/httpd/conf.d/zz-ypnus-forward.conf && systemctl reload httpd
set -euo pipefail
CONF="${CONF:-/etc/httpd/conf.d/zz-ypnus-forward.conf}"; WEB="${WEB:-/var/www/letsencrypt}"
LIVE="${LIVE:-/etc/letsencrypt/live/ypnus-forward}"; CTL="${CTL:-apachectl}"
CERTBOT="$(command -v certbot || echo /opt/certbot/bin/certbot)"
RELOAD="${RELOAD:-systemctl reload httpd}"
NAMES=(store.ypnus.com aipropertyinvest.ypnus.com)
apply() { # $1 = file with the new config; keeps the old one if Apache rejects it
  local old=""; [ -f "$CONF" ] && { old="$(mktemp)"; cp -p "$CONF" "$old"; }
  install -m 644 "$1" "$CONF"
  if ! $CTL configtest; then
    if [ -n "$old" ]; then cp -p "$old" "$CONF"; else rm -f "$CONF"; fi
    echo "Apache rejected the config; nothing changed" >&2; exit 1
  fi
  $RELOAD
}
port80() { cat <<X
<VirtualHost *:80>
    ServerName ${NAMES[0]}
    ServerAlias ${NAMES[1]}
    Alias /.well-known/acme-challenge/ $WEB/.well-known/acme-challenge/
    <Directory "$WEB/.well-known/acme-challenge/">
        Require all granted
    </Directory>
    RewriteEngine On
    RewriteCond %{REQUEST_URI} !^/\.well-known/acme-challenge/
    RewriteRule ^ https://ypnus.com/ [R=301,L,QSD]
</VirtualHost>
X
}
port443() { cat <<X
<VirtualHost *:443>
    ServerName ${NAMES[0]}
    ServerAlias ${NAMES[1]}
    SSLEngine on
    SSLCertificateFile    $LIVE/fullchain.pem
    SSLCertificateKeyFile $LIVE/privkey.pem
    RewriteEngine On
    RewriteRule ^ https://ypnus.com/ [R=301,L,QSD]
</VirtualHost>
X
}
T="$(mktemp)"; mkdir -p "$WEB/.well-known/acme-challenge"
if [ ! -f "$LIVE/fullchain.pem" ]; then
  port80 > "$T"; apply "$T"
  "$CERTBOT" certonly --webroot -w "$WEB" --cert-name ypnus-forward -d "${NAMES[0]}" -d "${NAMES[1]}" --non-interactive --keep-until-expiring
fi
{ port80; port443; } > "$T"; apply "$T"; rm -f "$T"
echo "Forwarding is on"
