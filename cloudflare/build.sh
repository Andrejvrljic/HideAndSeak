#!/bin/sh
# Stellt nur die Dateien zusammen, die Besucher brauchen.
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir dist
cp -r index.html style.css CREDITS.md src vendor assets dist/
printf '/assets/tex/*\n  Cache-Control: public, max-age=86400\n/*\n  X-Content-Type-Options: nosniff\n' > dist/_headers
