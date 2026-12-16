#!/bin/bash
# One-time root setup for the Buildom API at https://buildom-api.harshchaudhary.com.np
# on the Zedfo LXC (same pattern as the Chiya POS demo). Run as root:
#   bash /home/harsh/tmp/install-buildom.sh
# Touches only: Postgres role+db buildom_demo, buildom.service, /etc/sudoers.d/harsh-buildom,
# and the new vhost file for buildom-api.harshchaudhary.com.np. Safe to run again.
set -eu
APP=/home/harsh/apps/buildom
ENV=$APP/shared/.env
HOST=buildom-api.harshchaudhary.com.np
PORT=4320
[ -f "$APP/current/app.js" ] || { echo "release missing in $APP/current"; exit 1; }
[ -f "$ENV" ] || { echo "$ENV missing (deploy-buildom.sh writes it)"; exit 1; }

# 1. Postgres role + database. The password only goes into the app's .env.
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='buildom_demo'" | grep -q 1; then
  PW=$(openssl rand -hex 20)
  sudo -u postgres psql -q -c "CREATE ROLE buildom_demo LOGIN PASSWORD '$PW';"
  sudo -u postgres psql -q -c "CREATE DATABASE buildom_demo OWNER buildom_demo;"
  sudo -u postgres psql -q -c "REVOKE ALL ON DATABASE buildom_demo FROM PUBLIC;"
  sed -i "s#^DATABASE_URL=.*#DATABASE_URL=postgresql://buildom_demo:$PW@127.0.0.1:5432/buildom_demo?schema=public#" "$ENV"
  echo "postgres role + db created"
else
  echo "postgres role exists"
fi
chown harsh:harsh "$ENV"; chmod 600 "$ENV"

# 2. app service inside harsh.slice. app.js applies migrations and the seed in-process at boot.
cat > /etc/systemd/system/buildom.service <<EOF
[Unit]
Description=Buildom API (Node)
After=network.target postgresql.service
[Service]
User=harsh
Group=harsh
Slice=harsh.slice
WorkingDirectory=$APP/current
EnvironmentFile=$ENV
Environment=NODE_ENV=production
Environment=HOST=127.0.0.1
Environment=PORT=$PORT
ExecStart=/usr/bin/node app.js
Restart=always
RestartSec=3
MemoryMax=512M
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
EOF

# 3. let harsh restart his own app after a deploy (nothing else)
cat > /tmp/harsh-buildom.sudo <<'EOF'
harsh ALL=(root) NOPASSWD: /bin/systemctl restart buildom.service, /bin/systemctl status buildom.service
EOF
visudo -cf /tmp/harsh-buildom.sudo
install -m 440 /tmp/harsh-buildom.sudo /etc/sudoers.d/harsh-buildom

systemctl daemon-reload
systemctl enable --now buildom.service
systemctl restart buildom.service
for i in $(seq 1 20); do
  curl -fsS -o /dev/null http://127.0.0.1:$PORT/api/v1/health 2>/dev/null && break
  sleep 2
done
curl -fsS -o /dev/null -w "app on :$PORT -> %{http_code}\n" http://127.0.0.1:$PORT/api/v1/health || { journalctl -u buildom -n 40 --no-pager; exit 1; }

# 4. nginx vhost (new file only; rolled back if nginx -t fails). Wildcard cert already covers it.
F=/etc/nginx/sites-available/$HOST
if [ -f "$F" ] && ! grep -q "harsh-site:buildom" "$F"; then echo "$F exists and is not ours"; exit 1; fi
cat > "$F" <<EOF
# harsh-site:buildom  (Node API, harsh area)
server {
    listen 80;
    listen [::]:80;
    server_name $HOST;
    location ^~ /.well-known/acme-challenge/ { root /var/www/harsh-acme; }
    location / { return 301 https://\$host\$request_uri; }
}
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name $HOST;
    ssl_certificate     /etc/letsencrypt/live/harshchaudhary-wildcard/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/harshchaudhary-wildcard/privkey.pem;
    access_log /var/log/nginx/buildom.access.log harsh_cf;
    error_log  /var/log/nginx/buildom.error.log;
    # photo and ID uploads are capped at 8 MB by the API; a few files per request
    client_max_body_size 30m;
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 60s;
    }
}
EOF
ln -sfn "$F" /etc/nginx/sites-enabled/$HOST
if nginx -t; then
  systemctl reload nginx
else
  rm -f /etc/nginx/sites-enabled/$HOST "$F"; echo "nginx -t failed, vhost removed"; exit 1
fi
curl -fsS -o /dev/null -w "https://$HOST -> %{http_code}\n" --resolve $HOST:443:127.0.0.1 https://$HOST/api/v1/health -k
echo "done"
