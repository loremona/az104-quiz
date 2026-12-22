#!/bin/sh
# Esegue test/test.html in Chrome headless e stampa i risultati.
cd "$(dirname "$0")" && google-chrome-stable --headless=new --disable-gpu --no-sandbox --allow-file-access-from-files \
  --dump-dom "file://$PWD/test.html" 2>/dev/null | sed -n '/<pre id="out">/,/<\/pre>/p' | sed 's/<[^>]*>//g'
