#!/bin/bash
set -eu
PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" mise exec node@24.22.2 -- npx -y playwright@1.63.0 install chromium webkit
ls "$HOME/.cache/ms-playwright"
