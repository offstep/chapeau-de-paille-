#!/usr/bin/env bash
set -euo pipefail

ARCHIVE="chapeau-command-center.zip"
WORK=".dashboard-deploy"
OUTPUT="dashboard-public"

test -f "$ARCHIVE" || { echo "Dashboard archive not found: $ARCHIVE"; exit 1; }
rm -rf "$WORK" "$OUTPUT"
mkdir -p "$WORK"
unzip -q "$ARCHIVE" -d "$WORK"

APP_DIR="$(find "$WORK" -type f -name package.json -not -path '*/node_modules/*' -print -quit | xargs -r dirname)"
if [ -z "$APP_DIR" ]; then
  APP_DIR="$(find "$WORK" -type f -name index.html -not -path '*/node_modules/*' -print -quit | xargs -r dirname)"
fi
test -n "$APP_DIR" || { echo "No package.json or index.html found in dashboard archive"; find "$WORK" -maxdepth 4 -type f | head -80; exit 1; }

if [ -f "$APP_DIR/package.json" ]; then
  echo "Building dashboard from $APP_DIR"
  npm --prefix "$APP_DIR" install
  npm --prefix "$APP_DIR" run build
  BUILD_DIR=""
  for candidate in "$APP_DIR/dist" "$APP_DIR/build" "$APP_DIR/out" "$APP_DIR/.output/public"; do
    if [ -f "$candidate/index.html" ]; then BUILD_DIR="$candidate"; break; fi
  done
  test -n "$BUILD_DIR" || { echo "Build completed but no static output directory with index.html was found"; find "$APP_DIR" -maxdepth 3 -name index.html -print; exit 1; }
else
  echo "Using static dashboard from $APP_DIR"
  BUILD_DIR="$APP_DIR"
fi

mkdir -p "$OUTPUT"
cp -a "$BUILD_DIR"/. "$OUTPUT"/
test -f "$OUTPUT/index.html" || { echo "Dashboard output is missing index.html"; exit 1; }
printf '%s\n' '{"rewrites":[{"source":"/(.*)","destination":"/index.html"}]}' > "$OUTPUT/vercel.json"
echo "Dashboard ready in $OUTPUT"
