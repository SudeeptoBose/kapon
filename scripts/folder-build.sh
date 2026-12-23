#!/bin/sh
# Builds a copy that runs from any folder and avoids names that start with an underscore.
set -e
ASSET_PREFIX=. npx next build
rm -rf out/site && mkdir -p out/site
cp out/index.html out/icon.svg out/site/
cp -r out/_next out/site/assets
find out/site/assets -name '_*' -delete
find out/site -type f \( -name '*.js' -o -name '*.html' -o -name '*.css' \) -exec sed -i 's#_next/#assets/#g' {} +
sed -i 's#href="/icon.svg#href="./icon.svg#g' out/site/index.html
