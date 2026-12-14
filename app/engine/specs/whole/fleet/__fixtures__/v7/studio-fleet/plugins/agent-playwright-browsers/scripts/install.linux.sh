#!/bin/bash
set -eu
want=208593d4e1bcd8f8fe5f869cad1cc332dc7f1d70dc1d58c102dc3ac36e30f26c
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
curl -fsSL -o "$tmp/playwright-core.tgz" https://registry.npmjs.org/playwright-core/-/playwright-core-1.63.0.tgz
[ "$(sha256sum "$tmp/playwright-core.tgz" | cut -d' ' -f1)" = "$want" ] || { echo "agent-playwright-browsers: the package is not the one pinned" >&2; exit 1; }
tar -xzf "$tmp/playwright-core.tgz" -C "$tmp"
PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" mise exec node@24.22.2 -- node "$tmp/package/cli.js" install chromium webkit
ls "$HOME/.cache/ms-playwright"
