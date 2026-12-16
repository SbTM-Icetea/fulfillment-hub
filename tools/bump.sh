#!/usr/bin/env bash
# Naikkan nomor build: APP_BUILD di index.html + nama cache service worker di sw.js.
# Pakai: tools/bump.sh            → build berikutnya (mis. 125 → 126)
#        tools/bump.sh 130        → set ke 130
set -euo pipefail
cd "$(dirname "$0")/.."
cur=$(grep -o "APP_BUILD = '[0-9]*'" index.html | grep -o "[0-9]*")
new=${1:-$((cur + 1))}
sed -i "s/APP_BUILD = '$cur'/APP_BUILD = '$new'/" index.html
sed -i "s/fulfillment-hub-b[0-9]*/fulfillment-hub-b$new/" sw.js
grep -q "APP_BUILD = '$new'" index.html && grep -q "fulfillment-hub-b$new'" sw.js
echo "build $cur → $new"
