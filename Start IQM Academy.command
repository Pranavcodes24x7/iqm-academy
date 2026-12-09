#!/bin/bash
# Double-click to open IQM Academy at http://localhost:8081
# Progress in local mode is saved in your browser for this exact address, so the launcher always
# uses port 8081: if IQM Academy is already running there it simply opens it again.
cd "$(dirname "$0")"
PORT=8081
URL="http://localhost:$PORT"
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "IQM Academy is already running at $URL — opening it."
  open "$URL"
  exit 0
fi
echo "IQM Academy running at $URL  (keep this window open; close it to stop)"
(sleep 1 && open "$URL") &
exec python3 -m http.server $PORT --bind 127.0.0.1
