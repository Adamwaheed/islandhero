#!/bin/bash
# Double-click to start IslandHero locally (installs on first run).
cd "$(dirname "$0")"
export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
[ -x /opt/homebrew/bin/node ] && export PATH="/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null; then echo "Node.js is not installed. Install it from https://nodejs.org and run this again."; read -r; exit 1; fi
echo "Using Node $(node -v)"
[ -f .env ] || cp .env.example .env
if [ ! -d node_modules ]; then echo "Installing packages (first run only)…"; npm install || { echo "npm install failed"; read -r; exit 1; }; fi
# sample Heroes: run "npm run seed" by hand if you ever want them (simulator only)
if grep -qE '^TELEGRAM_BOT_TOKEN=.+' .env; then
  echo "Telegram bot is on (the app polls Telegram itself)."
  ( sleep 6; open http://localhost:3000 ) &
else
  ( sleep 6; open http://localhost:3000; sleep 1; open http://localhost:3000/dev/telegram ) &
fi
npm run dev
