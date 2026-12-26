#!/bin/sh
# Starts the app and opens it in your browser (Mac and Linux)
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Install Node.js first: https://nodejs.org"; exit 1; }
(sleep 1; if command -v open >/dev/null; then open http://127.0.0.1:8790; elif command -v xdg-open >/dev/null; then xdg-open http://127.0.0.1:8790; fi) >/dev/null 2>&1 &
exec node src/server.mjs
