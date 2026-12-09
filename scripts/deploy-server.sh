#!/bin/bash
set -euo pipefail

# IslandHero (islandhero.org) → 200.141.9.105, the server that runs vksurvey, Notefy, udhuhilaa, badrs and the Umrah guide.
# Same pattern as those apps, and as isolated: its own system user ("ehee"), its own folders
# (/opt/ehee/app, /var/lib/ehee for the SQLite database, /etc/ehee/env for settings), its own systemd
# service, its own port (3011, loopback only), its own Caddy site. Nothing outside those is written,
# except the Caddy site with --caddy.
#
#   bash scripts/deploy-server.sh --setup    first time only: create the user and folders (then as below)
#
# Settings: production uses this Mac's .env unchanged, except DATABASE_PATH, APP_URL, TELEGRAM_MODE, PORT and
# HOSTNAME, which are the server's own. The previous server settings are kept as /etc/ehee/env.bak.<time>.
#   bash scripts/deploy-server.sh            copy .env up, build, ship, (re)start, check
#   bash scripts/deploy-server.sh --keep-env …without touching the server's settings
#   bash scripts/deploy-server.sh --caddy    …and add islandhero.org to Caddy and point the Telegram bot's
#                                            webhook at it (only once DNS points at this server)
#
# SSH is key-based as for the other apps (root@200.141.9.105). Nothing here asks for or stores a password.

SERVER="200.141.9.105"
APP="ehee"
DOMAIN="islandhero.org"
PORT="3011"
SSH="ssh -o BatchMode=yes -o ServerAliveInterval=15 root@$SERVER"
RSYNC_SSH="ssh -o BatchMode=yes -o ServerAliveInterval=15"
SETUP=0; CADDY=0; ENVSYNC=1
for a in "$@"; do case "$a" in --setup) SETUP=1;; --caddy) CADDY=1;; --keep-env) ENVSYNC=0;; *) echo "unknown option $a"; exit 1;; esac; done

cd "$(dirname "$0")/.."

# ── [setup] one time: user, folders, settings ────────────────────────────────
if [ $SETUP = 1 ]; then
  echo "==> [setup] Creating the $APP user and folders ..."
  $SSH "set -e
    id $APP >/dev/null 2>&1 || useradd --system --home /var/lib/$APP --shell /usr/sbin/nologin $APP
    mkdir -p /opt/$APP/app /var/lib/$APP /etc/$APP
    chown -R $APP:$APP /opt/$APP /var/lib/$APP
    chmod 750 /var/lib/$APP
    owner=\$(ss -ltnp 2>/dev/null | grep ':$PORT ' || true)
    if [ -n \"\$owner\" ] && ! systemctl is-active --quiet $APP; then echo \"   port $PORT is taken: \$owner\"; exit 1; fi
    echo '   ok'"

fi

# ── settings: this Mac's .env → /etc/ehee/env (every deploy, unless --keep-env) ──
if [ $SETUP = 1 ] || [ $ENVSYNC = 1 ]; then
  echo "==> [settings] Uploading settings to /etc/$APP/env (this Mac's .env as it is, plus the server's own address/paths) ..."
  [ -f .env ] || { echo "   no .env here"; exit 1; }
  # Every setting from .env goes up unchanged, except these five, which must be the server's own.
  ENVFILE="$(mktemp)"; trap 'rm -f "$ENVFILE"' EXIT
  grep -vE '^(DATABASE_PATH|APP_URL|TELEGRAM_MODE|PORT|HOSTNAME|NODE_ENV)=' .env > "$ENVFILE"
  if grep -q '^OTP_SECRET=change-me' "$ENVFILE"; then echo "   OTP_SECRET in .env is still the placeholder — set a long random value first"; exit 1; fi
  cat >> "$ENVFILE" <<ENV

# --- server-only values (added by scripts/deploy-server.sh) ---
DATABASE_PATH=/var/lib/$APP/ehee.db
APP_URL=https://$DOMAIN
TELEGRAM_MODE=webhook
PORT=$PORT
HOSTNAME=127.0.0.1
ENV
  if $SSH "test -f /etc/$APP/env"; then
    $SSH "cp /etc/$APP/env /etc/$APP/env.bak.\$(date +%Y%m%d%H%M%S)"
    echo "   (previous settings kept as /etc/$APP/env.bak.*)"
  fi
  $SSH "id $APP >/dev/null 2>&1 || { echo '   no $APP user yet — run with --setup first'; exit 1; }
    mkdir -p /etc/$APP; umask 077; cat > /etc/$APP/env.new && chown root:$APP /etc/$APP/env.new && chmod 640 /etc/$APP/env.new && mv /etc/$APP/env.new /etc/$APP/env" < "$ENVFILE"
  echo "   uploaded $(wc -l < "$ENVFILE" | tr -d ' ') settings"
fi

# ── [0/6] Preflight ──────────────────────────────────────────────────────────
echo "==> [0/6] Preflight ..."
$SSH "set -e
  id $APP >/dev/null 2>&1 || { echo '   no $APP user — run: bash scripts/deploy-server.sh --setup'; exit 1; }
  test -f /etc/$APP/env || { echo '   missing /etc/$APP/env — run with --setup'; exit 1; }
  grep -q '^PORT=$PORT\$' /etc/$APP/env || { echo '   /etc/$APP/env must say PORT=$PORT'; exit 1; }
  owner=\$(ss -ltnp 2>/dev/null | grep ':$PORT ' || true)
  if [ -n \"\$owner\" ] && ! systemctl is-active --quiet $APP; then echo \"   port $PORT is taken: \$owner\"; exit 1; fi
  command -v node >/dev/null || { echo '   Node.js is not installed on the server'; exit 1; }
  echo \"   ok (server node \$(node -v))\""

# ── [1/6] Build locally ──────────────────────────────────────────────────────
echo "==> [1/6] Building locally ..."
rm -rf .next-server
NEXT_OUTPUT=standalone NEXT_DIST_DIR=.next-server npm run build

# ── [2/6] Assemble the standalone bundle ─────────────────────────────────────
echo "==> [2/6] Assembling standalone bundle ..."
rm -rf .deploy-stage && mkdir -p .deploy-stage
cp -R .next-server/standalone/ .deploy-stage/
# No local database, test files or settings in the bundle: the server has its own.
rm -rf .deploy-stage/data .deploy-stage/_to_delete
rm -f .deploy-stage/.env .deploy-stage/.env.* .deploy-stage/*.command
mkdir -p .deploy-stage/.next-server/static
cp -R .next-server/static/ .deploy-stage/.next-server/static/
[ -d public ] && cp -R public/ .deploy-stage/public/ || true
# better-sqlite3 is native code, but its package carries ready builds for every platform
# (prebuilds/linux-x64.node among them), so the bundle runs on the Linux server as it is.
test -f .deploy-stage/node_modules/better-sqlite3/prebuilds/linux-x64.node \
  || { echo "   better-sqlite3 has no Linux build in the bundle — stopping"; exit 1; }

# ── [3/6] Ship ───────────────────────────────────────────────────────────────
echo "==> [3/6] Shipping app ..."
rsync -az --delete -e "$RSYNC_SSH" .deploy-stage/ "root@$SERVER:/opt/$APP/app/"
$SSH "chown -R $APP:$APP /opt/$APP"
rm -rf .deploy-stage .next-server

# ── [4/6] systemd service ────────────────────────────────────────────────────
echo "==> [4/6] Restarting $APP ..."
$SSH "set -e
  cat > /etc/systemd/system/$APP.service.new <<'UNIT'
# ehee (Next.js standalone) — islandhero.org
[Unit]
Description=IslandHero — urgent help from neighbours (Next.js)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$APP
Group=$APP
WorkingDirectory=/opt/$APP/app
EnvironmentFile=/etc/$APP/env
Environment=NODE_ENV=production
ExecStart=/usr/bin/node /opt/$APP/app/server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/$APP
MemoryMax=512M

[Install]
WantedBy=multi-user.target
UNIT
  if ! cmp -s /etc/systemd/system/$APP.service.new /etc/systemd/system/$APP.service; then
    mv /etc/systemd/system/$APP.service.new /etc/systemd/system/$APP.service; systemctl daemon-reload; systemctl enable $APP >/dev/null 2>&1
  else rm -f /etc/systemd/system/$APP.service.new; fi
  systemctl restart $APP"

# ── [5/6] Caddy site + Telegram webhook (only when asked, once DNS points here) ──
if [ $CADDY = 1 ]; then
  echo "==> [5/6] Caddy site for $DOMAIN ..."
  $SSH "set -e
    if grep -qE '^$DOMAIN[ ,{]' /etc/caddy/Caddyfile; then echo '   already there'; else
      cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak.\$(date +%Y%m%d%H%M%S)
      printf '%s\n' '$DOMAIN {' '	encode zstd gzip' '	reverse_proxy 127.0.0.1:$PORT' '	header {' '		Strict-Transport-Security \"max-age=31536000\"' '		X-Content-Type-Options \"nosniff\"' '		Referrer-Policy \"strict-origin-when-cross-origin\"' '	}' '}' 'www.$DOMAIN {' '	redir https://$DOMAIN{uri} permanent' '}' >> /etc/caddy/Caddyfile
      caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 && systemctl reload caddy && echo '   added and reloaded' \
        || { echo '   Caddy rejected it — restoring'; cp \$(ls -t /etc/caddy/Caddyfile.bak.* | head -1) /etc/caddy/Caddyfile; exit 1; }
    fi"
  echo "==> [5/6] Pointing the Telegram bot at https://$DOMAIN ..."
  sleep 8   # give Caddy a moment to get the certificate
  $SSH "set -a; . /etc/$APP/env; set +a
    curl -s -X POST \"https://api.telegram.org/bot\$TELEGRAM_BOT_TOKEN/setWebhook\" \
      -d url=https://$DOMAIN/api/telegram/webhook -d secret_token=\"\$TELEGRAM_WEBHOOK_SECRET\" \
      -d 'allowed_updates=[\"message\",\"callback_query\"]' | sed 's/^/   /'; echo"
else
  echo "==> [5/6] Caddy and the Telegram webhook unchanged"
fi

# ── [6/6] Health check ───────────────────────────────────────────────────────
echo "==> [6/6] Health check ..."
sleep 4
$SSH "curl -s -o /dev/null -w '   local :$PORT/ -> HTTP %{http_code}\n' http://127.0.0.1:$PORT/ || true
  systemctl is-active $APP | sed 's/^/   service: /'
  journalctl -u $APP -n 5 --no-pager -o cat | sed 's/^/   | /'
  free -m | awk '/Mem:/{print \"   memory available: \" \$7 \" MB\"}'"

echo ""
if [ $CADDY = 1 ] || $SSH "grep -qE '^$DOMAIN[ ,{]' /etc/caddy/Caddyfile"; then
  echo "==> Done. Live at https://$DOMAIN"
else
  echo "==> Done. Running on $SERVER at 127.0.0.1:$PORT — point $DOMAIN and www.$DOMAIN at $SERVER, then run with --caddy"
fi
