#!/bin/sh
set -eu
cd "$(dirname "$0")"
node tokens.mjs
pnpm exec tsc --noEmit
pnpm exec design check
pnpm exec design design --project graphite --check
pnpm exec design design --project spwn --check
pnpm run test
