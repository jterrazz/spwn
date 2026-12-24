#!/bin/bash
set -euo pipefail

out="$PWD/.artifacts/packages"
mkdir -p "$out"
build() (
    cd "$(mktemp -d "$RUNNER_TEMP/package-$1.XXXXXX")"
    git init -q
    git fetch -q --depth=1 "https://github.com/jterrazz/package-$1.git" "$2"
    git checkout -q --detach "$2"
    npm ci --no-audit --no-fund
    npm run build
    npm pack --pack-destination "$out"
)

build typescript cdbad6565913cc67d13169ff480fefb863584c76
build test 4382d2f3936d9ad3d35d79bff7015fe99736370e
cd "$out"
shasum -a 256 -c <<'SUMS'
846b7b28efd2bca534bdc929ddac42e04a0a1f605a92cf1baca24610810b725a  jterrazz-typescript-12.4.0.tgz
a3d26afaa13419bb2d0f67ca39405d3a617fb89c08833c0a2efe70157a245b5c  jterrazz-test-19.2.0.tgz
SUMS
