#!/bin/bash
# One-time root setup for the Buildom staff dashboard at https://buildom-admin.harshchaudhary.com.np
# Run as root:  bash /home/harsh/tmp/install-buildom-admin.sh
# Touches only: buildom-admin.service, /etc/sudoers.d/harsh-buildom-admin, and the new vhost file.
# Safe to run again.
set -eu
APP=/home/harsh/apps/buildom-admin
HOST=buildom-admin.harshchaudhary.com.np
PORT=4321
[ -f "$APP/current/apps/web/server.js" ] || { echo "release missing in $APP/current"; exit 1; }

# 1. Next.js standalone server inside harsh.slice. It calls the API on loopback.
cat > /etc/systemd/system/buildom-admin.service <<EOF
[Unit]
Description=Buildom staff dashboard (Next.js)
After=network.target buildom.service
[Service]
User=harsh
Group=harsh
Slice=harsh.slice
WorkingDirectory=$APP/current/apps/web
Environment=NODE_ENV=production
Environment=HOSTNAME=127.0.0.1
Environment=PORT=$PORT
Environment=API_URL=http://127.0.0.1:4320/api/v1
Environment=NEXT_TELEMETRY_DISABLED=1
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3
MemoryMax=384M
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
EOF

# 2. let harsh restart it after a deploy (nothing else)
cat > /tmp/harsh-buildom-admin.sudo <<'EOF'
harsh ALL=(root) NOPASSWD: /bin/systemctl restart buildom-admin.service, /bin/systemctl status buildom-admin.service
EOF
visudo -cf /tmp/harsh-buildom-admin.sudo
install -m 440 /tmp/harsh-buildom-admin.sudo /etc/sudoers.d/harsh-buildom-admin

systemctl daemon-reload
systemctl enable --now buildom-admin.service
systemctl restart buildom-admin.service
for i in $(seq 1 20); do
  curl -fsS -o /dev/null http://127.0.0.1:$PORT/admin/login 2>/dev/null && break
  sleep 2
done
curl -fsS -o /dev/null -w "dashboard on :$PORT -> %{http_code}\n" http://127.0.0.1:$PORT/admin/login || { journalctl -u buildom-admin -n 40 --no-pager; exit 1; }

# 3. nginx vhost (new file only; rolled back if nginx -t fails). Wildcard cert covers it.
F=/etc/nginx/sites-available/$HOST
if [ -f "$F" ] && ! grep -q "harsh-site:buildom-admin" "$F"; then echo "$F exists and is not ours"; exit 1; fi
cat > "$F" <<EOF
# harsh-site:buildom-admin  (Next.js, harsh area)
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
    access_log /var/log/nginx/buildom-admin.access.log harsh_cf;
    error_log  /var/log/nginx/buildom-admin.error.log;
    # staff-only tool: keep it out of search engines
    add_header X-Robots-Tag "noindex, nofollow" always;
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
curl -fsS -o /dev/null -w "https://$HOST -> %{http_code}\n" --resolve $HOST:443:127.0.0.1 https://$HOST/admin/login -k
echo "done"
