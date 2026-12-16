#!/usr/bin/env bash
# Deploys the staff dashboard (apps/web) to https://buildom-admin.harshchaudhary.com.np (no root needed).
# Usage (Git Bash, repo root): bash deploy/server/deploy-admin.sh
# First time only: also run deploy/server/install-buildom-admin.sh as root (staged to ~/tmp).
set -e
cd "$(dirname "$0")/../.."
R=$(git rev-parse --short HEAD)

npm run build:shared >/dev/null
(cd apps/web && npx next build >/dev/null)

# Next's standalone output leaves static assets out; they go next to server.js.
OUT=bundle/admin
rm -rf "$OUT"; mkdir -p "$OUT"
cp -r apps/web/.next/standalone/. "$OUT/"
mkdir -p "$OUT/apps/web/.next" && cp -r apps/web/.next/static "$OUT/apps/web/.next/static"
cp -r apps/web/public "$OUT/apps/web/public"
rm -f "$OUT/apps/web/.env" "$OUT/apps/web/.env.local"   # config comes from the systemd unit

tar -C "$OUT" -czf - . | ssh harsh-server "set -e
  A=~/apps/buildom-admin; mkdir -p \$A/releases/$R; tar -xzf - -C \$A/releases/$R
  ln -sfn \$A/releases/$R \$A/current
  if systemctl cat buildom-admin.service >/dev/null 2>&1; then sudo -n /bin/systemctl restart buildom-admin.service; else
    echo 'buildom-admin.service not installed yet: run install-buildom-admin.sh as root'; fi
  cd \$A/releases && ls -1t | tail -n +4 | xargs -r rm -rf"
echo "uploaded admin release $R"
