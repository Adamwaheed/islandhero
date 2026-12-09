#!/bin/bash
# Double-click once DNS for islandhero.org points at 200.141.9.105: deploys, adds the HTTPS site in Caddy,
# and points the Telegram bot at https://islandhero.org.
cd "$(dirname "$0")"
export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
[ -x /opt/homebrew/bin/node ] && export PATH="/opt/homebrew/bin:$PATH"
SERVER=200.141.9.105
ok=1
for h in islandhero.org www.islandhero.org; do
  ip="$(dig +short "$h" @1.1.1.1 | grep -E '^[0-9.]+$' | tail -1)"
  echo "DNS  $h -> ${ip:-(nothing yet)}"
  [ "$ip" = "$SERVER" ] || ok=0
done
if [ $ok = 1 ]; then
  bash scripts/deploy-server.sh --caddy
  echo; echo "Checking https://islandhero.org ..."; sleep 5
  curl -s -o /dev/null -w "https://islandhero.org -> HTTP %{http_code}\n" https://islandhero.org/ || echo "not answering yet (certificate may still be on its way — try again in a minute)"
else
  echo; echo "DNS doesn't point at $SERVER yet (it can take a few minutes to an hour). Nothing was changed. Try again later."
fi
echo; echo "Finished. Press Enter to close."; read -r
