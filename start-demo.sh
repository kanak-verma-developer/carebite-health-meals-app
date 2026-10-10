#!/usr/bin/env bash
cd "$(dirname "$0")/backend" || exit 1
command -v node >/dev/null || { echo "Install Node.js LTS first: https://nodejs.org"; exit 1; }
[ -d node_modules ] || npm install --no-audit --no-fund || exit 1
echo "Open http://localhost:3000"; node server.js
