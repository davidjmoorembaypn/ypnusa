#!/bin/bash
# Turns a fresh Amazon Linux 2023 server into the home of one site. Safe to run again.
# Started by site-sync. Prints no private values.
set -euo pipefail
KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=/dev/null
. "$KIT/site.conf"
echo "=== site install start $(date -u +%FT%TZ)"

NODE_VERSION=v24.24.0
NODE_SHA_X64=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17

# ---- packages
dnf install -y httpd mod_ssl bind-utils tar gzip xz openssl python3 python3-pip util-linux
command -v aws >/dev/null || dnf install -y awscli-2
if ! command -v certbot >/dev/null && ! dnf install -y certbot; then
  python3 -m venv /opt/certbot
  /opt/certbot/bin/pip install --quiet --upgrade pip certbot
  ln -sf /opt/certbot/bin/certbot /usr/local/bin/certbot
fi

# ---- swap, so a small server survives a busy moment
if [ ! -f /swapfile ]; then
  dd if=/dev/zero of=/swapfile bs=1M count=1024 status=none
  chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap defaults 0 0' >> /etc/fstab
fi

# ---- Node
if [ "$(/opt/node/bin/node -v 2>/dev/null || true)" != "$NODE_VERSION" ]; then
  tmp="$(mktemp -d /var/tmp/node-XXXXXX)"
  curl -fsSL --retry 3 -o "$tmp/node.tar.xz" "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-linux-x64.tar.xz"
  echo "$NODE_SHA_X64  $tmp/node.tar.xz" | sha256sum -c -
  mkdir -p "$tmp/node" && tar -xJf "$tmp/node.tar.xz" -C "$tmp/node" --strip-components=1
  rm -rf /opt/node.old
  if [ -d /opt/node ]; then mv /opt/node /opt/node.old; fi
  mv "$tmp/node" /opt/node
  rm -rf "$tmp"
fi

# ---- user and folders
id site >/dev/null 2>&1 || useradd --system --home-dir /var/lib/site --shell /sbin/nologin site
install -d -m 755 /opt/site /opt/site/releases /etc/site
install -d -o site -g site -m 750 /var/lib/site
install -d -m 700 /var/lib/site-kit /var/backups/site
install -m 755 "$KIT/server/site-sync.sh" /usr/local/sbin/site-sync

# ---- the site as a service
cat > /etc/systemd/system/site.service <<'U'
[Unit]
Description=The website
After=network-online.target
Wants=network-online.target
ConditionPathExists=/opt/site/current/server.js

[Service]
User=site
Group=site
WorkingDirectory=/opt/site/current
EnvironmentFile=/etc/site/app.env
ExecStart=/opt/node/bin/node server.js
Restart=always
RestartSec=3
SuccessExitStatus=143
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/site /opt/site/releases
# The website itself may not ask AWS for the server's credentials.
IPAddressDeny=169.254.169.254/32

[Install]
WantedBy=multi-user.target
U

# ---- jobs. The ones that restart the site share a lock, so they never overlap.
job() { # name, what it is, command, timer line
  cat > "/etc/systemd/system/$1.service" <<U
[Unit]
Description=$2
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
TimeoutStartSec=25min
ExecStart=$3
U
  cat > "/etc/systemd/system/$1.timer" <<U
[Unit]
Description=$2

[Timer]
OnActiveSec=2min
$4
RandomizedDelaySec=20

[Install]
WantedBy=timers.target
U
}
LOCK="/usr/bin/flock /run/site-change.lock"
NODE="/opt/node/bin/node /opt/site/kit/server"
job site-settings "Load private settings from AWS"      "$LOCK $NODE/load-settings.mjs" "OnUnitActiveSec=5min"
job site-update   "Install the newest release"          "$LOCK $NODE/update.mjs"        "OnUnitActiveSec=10min"
job site-backup   "Back up the site's data"             "/bin/bash /opt/site/kit/server/backup.sh" "OnUnitActiveSec=1h"
job site-cert     "Get and renew the certificate"       "/bin/bash /opt/site/kit/server/web.sh"    "OnUnitActiveSec=10min"
job site-status   "Report to the private bucket"        "$NODE/status.mjs"              "OnUnitActiveSec=5min"
job site-sync     "Fetch changes to the setup kit"      "/usr/local/sbin/site-sync"     "OnUnitActiveSec=10min"
systemctl daemon-reload
systemctl enable site.service

# ---- web server
cat > /etc/httpd/conf.d/000-unknown-host.conf <<'V'
# Any name that is not this site gets "not found".
<VirtualHost *:80>
    ServerName unknown-host.invalid
    RewriteEngine On
    RewriteRule ^ - [R=404,L]
</VirtualHost>
V
[ -s /etc/pki/tls/certs/localhost.crt ] || /usr/libexec/httpd-ssl-gencerts
bash "$KIT/server/web.sh" --no-certificate
systemctl enable --now httpd

# ---- first settings and first release. A missing release must not stop the rest.
$LOCK /opt/node/bin/node "$KIT/server/load-settings.mjs"
$LOCK /opt/node/bin/node "$KIT/server/update.mjs" || echo "NOTE: no release installed yet; tried again every 10 minutes"

for t in settings update backup cert status sync; do systemctl enable --now "site-$t.timer"; done
/opt/node/bin/node "$KIT/server/status.mjs" || true
echo "=== site install done $(date -u +%FT%TZ)"
