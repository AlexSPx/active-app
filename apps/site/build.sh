#!/usr/bin/env bash
set -euo pipefail

repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
site="$repo/apps/site"
model="$repo/tools/exercise-model"
output=${1:-"$repo/_site"}

mkdir -p "$output"
cp "$site"/{index.html,styles.css,script.js,exercise-viewer.html,exercises.css,library.css,library.js} "$output/"
if [[ -f "$site/landing.css" ]]; then
  cp "$site/landing.css" "$output/"
fi
python3 "$site/generate-library.py" "$output"
cp -R "$site"/{assets,legal} "$output/"
cp "$model"/{anatomy.glb,CC-BY-SA-4.0.txt,ICT-FaceKit-LICENSE.txt} "$output/assets/"
node "$site/build-viewer.mjs" "$output"
python3 "$site/verify.py" "$output"
