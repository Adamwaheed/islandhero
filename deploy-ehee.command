#!/bin/bash
# Double-click to deploy IslandHero to 200.141.9.105. First run also does the one-time server setup.
cd "$(dirname "$0")"
export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
[ -x /opt/homebrew/bin/node ] && export PATH="/opt/homebrew/bin:$PATH"
if ssh -o BatchMode=yes -o ConnectTimeout=15 root@200.141.9.105 'test -f /etc/ehee/env'; then
  bash scripts/deploy-server.sh "$@"
else
  bash scripts/deploy-server.sh --setup "$@"
fi
echo; echo "Finished. Press Enter to close."; read -r
