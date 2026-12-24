#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ARCHIVE="$REPO_ROOT/chapeau-command-center.zip"
WORK="$REPO_ROOT/.dashboard-deploy"
OUTPUT="$REPO_ROOT/dashboard-public"
OVERRIDES="$REPO_ROOT/dashboard-integration/overrides"

test -f "$ARCHIVE" || { echo "Dashboard archive not found: $ARCHIVE"; exit 1; }
rm -rf "$WORK" "$OUTPUT"
mkdir -p "$WORK"
unzip -q "$ARCHIVE" -d "$WORK"

APP_DIR="$(find "$WORK" -type f -name package.json -not -path '*/node_modules/*' -print -quit | xargs -r dirname)"
if [ -z "$APP_DIR" ]; then
  APP_DIR="$(find "$WORK" -type f -name index.html -not -path '*/node_modules/*' -print -quit | xargs -r dirname)"
fi
test -n "$APP_DIR" || { echo "No package.json or index.html found in dashboard archive"; find "$WORK" -maxdepth 4 -type f | head -80; exit 1; }

if [ -d "$OVERRIDES" ]; then
  echo "Applying dashboard integration overrides"
  cp -a "$OVERRIDES"/. "$APP_DIR"/
fi

if [ -f "$APP_DIR/package.json" ]; then
  echo "Installing, testing and building dashboard from $APP_DIR"
  npm --prefix "$APP_DIR" install
  npm --prefix "$APP_DIR" audit --omit=dev
  npm --prefix "$APP_DIR" run typecheck
  npm --prefix "$APP_DIR" test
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
if [ -f "$OUTPUT/app.js" ]; then
  grep -Fq 'Diagnostic fournisseur' "$OUTPUT/app.js" || { echo "Dashboard bundle is missing the rebuilt integrations screen"; exit 1; }
  grep -Eq 'app\.js\?v=[a-f0-9]{12}' "$OUTPUT/index.html" || { echo "Dashboard JavaScript URL is not cache-versioned"; exit 1; }
  grep -Eq 'styles\.css\?v=[a-f0-9]{12}' "$OUTPUT/index.html" || { echo "Dashboard stylesheet URL is not cache-versioned"; exit 1; }
fi
printf '%s\n' '{"rewrites":[{"source":"/(.*)","destination":"/index.html"}]}' > "$OUTPUT/vercel.json"
echo "Dashboard ready in $OUTPUT"
