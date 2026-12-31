#!/bin/bash
# Writes the web server's settings and looks after the certificate.
#   web.sh                    every 10 minutes: get, renew and use the certificate
#   web.sh --no-certificate   first install: only write the settings
set -euo pipefail
KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=/dev/null
. "${SITE_CONF:-$KIT/site.conf}"
CONF="${SITE_HTTPD_CONF:-/etc/httpd/conf.d/zz-site.conf}"
LIVE="${SITE_LE_LIVE:-/etc/letsencrypt/live}/$SITE_DOMAIN"
WEBROOT=/var/www/letsencrypt
STATE=/var/lib/site-kit

render() {
  local alias="" acme proxy
  [ "$SITE_WWW" = 1 ] && alias="    ServerAlias www.$SITE_DOMAIN"
  acme="    Alias /.well-known/acme-challenge/ $WEBROOT/.well-known/acme-challenge/
    <Directory \"$WEBROOT/.well-known/acme-challenge/\">
        Require all granted
    </Directory>"
  proxy="    ProxyRequests Off
    ProxyPreserveHost On
    ProxyTimeout 60
    AllowEncodedSlashes NoDecode
    RequestHeader unset X-Forwarded-Host early
    RequestHeader unset X-Forwarded-For early
    ProxyPass /.well-known/acme-challenge/ !
    ProxyPass / http://127.0.0.1:3000/ nocanon
    ProxyPassReverse / http://127.0.0.1:3000/"
  if [ ! -f "$LIVE/fullchain.pem" ]; then
    cat <<V
# Written by site-kit. No certificate yet, so the site answers on http.
<VirtualHost *:80>
    ServerName $SITE_DOMAIN
$alias
$acme
$proxy
    RequestHeader set X-Forwarded-Proto "http"
</VirtualHost>
V
    return
  fi
  cat <<V
# Written by site-kit.
<VirtualHost *:80>
    ServerName $SITE_DOMAIN
$alias
$acme
    RewriteEngine On
    RewriteCond %{REQUEST_URI} !^/\.well-known/acme-challenge/
    RewriteRule ^/?(.*)$ https://$SITE_DOMAIN/\$1 [R=301,L]
</VirtualHost>
<VirtualHost *:443>
    ServerName $SITE_DOMAIN
    SSLEngine on
    SSLCertificateFile    $LIVE/fullchain.pem
    SSLCertificateKeyFile $LIVE/privkey.pem
$proxy
    RequestHeader set X-Forwarded-Proto "https"
    RequestHeader set X-Forwarded-Port "443"
</VirtualHost>
V
  if [ "$SITE_WWW" = 1 ]; then
    cat <<V
<VirtualHost *:443>
    ServerName www.$SITE_DOMAIN
    SSLEngine on
    SSLCertificateFile    $LIVE/fullchain.pem
    SSLCertificateKeyFile $LIVE/privkey.pem
    Redirect permanent / https://$SITE_DOMAIN/
</VirtualHost>
V
  fi
}

# Puts new settings in only if the web server accepts them.
apply() {
  local new; new="$(mktemp)"
  render > "$new"
  if [ -f "$CONF" ] && cmp -s "$new" "$CONF"; then rm -f "$new"; return 0; fi
  [ -f "$CONF" ] && cp "$CONF" "$CONF.before"
  cat "$new" > "$CONF"; rm -f "$new"
  if ! apachectl configtest; then
    if [ -f "$CONF.before" ]; then mv "$CONF.before" "$CONF"; else rm -f "$CONF"; fi
    echo "web server settings were refused; kept the earlier ones" >&2
    return 1
  fi
  rm -f "$CONF.before"
  if systemctl is-active --quiet httpd; then systemctl reload httpd; fi
}

points_here() { [ "$(dig +short @1.1.1.1 "$1" A | grep -E '^[0-9.]+$' | sort -u)" = "$ME" ]; }

get_certificate() {
  local token names=(-d "$SITE_DOMAIN")
  if [ -f "$LIVE/fullchain.pem" ]; then
    certbot renew --quiet --deploy-hook "systemctl reload httpd"
    return
  fi
  [ "$SITE_LE_AGREED" = 1 ] || { echo "waiting for the owner to agree to the Let's Encrypt terms"; return 0; }
  # After a failure wait an hour, so Let's Encrypt does not lock the domain out.
  if [ -n "$(find "$STATE/cert.failed" -mmin -60 2>/dev/null)" ]; then return 0; fi
  token="$(curl -fsS -m 3 -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60')"
  ME="$(curl -fsS -m 3 -H "X-aws-ec2-metadata-token: $token" http://169.254.169.254/latest/meta-data/public-ipv4)"
  points_here "$SITE_DOMAIN" || { echo "waiting for $SITE_DOMAIN to point here"; return 0; }
  if [ "$SITE_WWW" = 1 ]; then
    points_here "www.$SITE_DOMAIN" || { echo "waiting for www.$SITE_DOMAIN to point here"; return 0; }
    names+=(-d "www.$SITE_DOMAIN")
  fi
  if certbot certonly --webroot -w "$WEBROOT" --cert-name "$SITE_DOMAIN" "${names[@]}" --non-interactive --agree-tos --register-unsafely-without-email --keep-until-expiring; then
    rm -f "$STATE/cert.failed"
  else
    touch "$STATE/cert.failed"
    return 1
  fi
}

case "${1:-}" in
  --render) render ;;
  --no-certificate) install -d "$WEBROOT/.well-known/acme-challenge"; apply ;;
  *) apply; get_certificate; apply ;;
esac
