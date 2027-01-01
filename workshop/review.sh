#!/bin/sh
set -eu
cd "$(dirname "$0")"
pnpm --filter @spwn/desktop build:proof
pnpm run build
dest=../.artifacts/design-review
cp -R ../.artifacts/desktop/proof/assets "$dest/"
cp ../.artifacts/desktop/proof/proof.html "$dest/index.html"
port=${REVIEW_PORT:-43797}
url=http://127.0.0.1:$port/
python3 -m http.server "$port" --bind 127.0.0.1 --directory "$dest" >../.artifacts/review.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
curl --silent --fail --retry 4 --retry-connrefused "${url}review.html" >/dev/null
kill -0 "$server"
for spec in src/__tests__/browser/*.mjs; do node "$spec" "$url"; done
node src/__tests__/review-all.mjs "$url"
