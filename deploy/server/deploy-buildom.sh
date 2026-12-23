#!/usr/bin/env bash
# Deploys the current HEAD's API to https://buildom-api.harshchaudhary.com.np (no root needed).
# Usage (Git Bash, repo root): bash deploy/server/deploy-buildom.sh
# First time only: also run deploy/server/install-buildom.sh as root (staged to ~/tmp).
set -e
cd "$(dirname "$0")/../.."
R=$(git rev-parse --short HEAD)

npm run build:shared >/dev/null
(cd apps/api && npx prisma generate >/dev/null && npx nest build)
node deploy/assemble-api.mjs >/dev/null
(cd bundle/api && npm install --omit=dev --no-workspaces --package-lock-only --no-audit --no-fund >/dev/null)

# First deploy: the server .env (DATABASE_URL is filled in by install-buildom.sh).
if ! ssh harsh-server 'test -f ~/apps/buildom/shared/.env'; then
  rnd() { node -e "console.log(require('crypto').randomBytes($1).toString('base64url'))"; }
  ADMIN_PW=$(tr -d '\r\n' < ~/.ssh/buildom_admin_password.txt)
  printf '%s\n' \
    "# Buildom API on the Zedfo LXC. Never commit." \
    "DATABASE_URL=set-by-install-buildom.sh" \
    "JWT_ACCESS_SECRET=$(rnd 48)" \
    "JWT_REFRESH_SECRET=$(rnd 48)" \
    "ACCESS_TOKEN_TTL=15m" \
    "REFRESH_TOKEN_TTL_DAYS=30" \
    "REFRESH_REUSE_GRACE_SECONDS=20" \
    "# No SMS provider yet: private friend test only. Before launch, turn on SMS in the admin panel." \
    "SMS_PROVIDER=console" \
    "DEMO_ALLOW_CONSOLE_OTP=true" \
    "UPLOAD_DIR=/home/harsh/apps/buildom/shared/uploads" \
    "PROVIDER_RESPONSE_HOURS=24" \
    "CORS_ORIGINS=" \
    "SEED_ADMIN_PHONE=9800000000" \
    "SEED_ADMIN_PASSWORD=$ADMIN_PW" \
    "CHECKPOINT_DISABLE=1" \
    "PRISMA_HIDE_UPDATE_MESSAGE=1" |
    ssh harsh-server 'umask 077; mkdir -p ~/apps/buildom/shared/uploads; cat > ~/apps/buildom/shared/.env'
  echo "wrote server .env"
fi

tar -C bundle/api -czf - . | ssh harsh-server "set -e
  A=~/apps/buildom; mkdir -p \$A/releases/$R; tar -xzf - -C \$A/releases/$R
  cd \$A/releases/$R && npm ci --omit=dev --no-audit --no-fund --loglevel=error
  ln -sfn \$A/releases/$R \$A/current
  if systemctl list-unit-files buildom.service >/dev/null 2>&1 && systemctl cat buildom.service >/dev/null 2>&1; then
    sudo -n /bin/systemctl restart buildom.service
  else
    echo 'buildom.service not installed yet: run install-buildom.sh as root'
  fi
  cd \$A/releases && ls -1t | tail -n +4 | xargs -r rm -rf"
echo "uploaded release $R"
