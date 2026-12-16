#!/bin/bash
set -euo pipefail

version=$(cat .bun-version)
case "$(uname -s)-$(uname -m)" in
    Linux-aarch64) target=linux-aarch64; sum=18656a3bf0ea5641f5796ae4213b75255579a70a0fded2f337933785568cdf84 ;;
    Darwin-arm64) target=darwin-aarch64; sum=b5d6bc2e13caf14e57c89661e89efd073ff16165b41bfe43882616410609cd10 ;;
    *) exit 2 ;;
esac
cd "$RUNNER_TEMP"
curl -fsSL --proto '=https' "https://github.com/oven-sh/bun/releases/download/bun-v$version/bun-$target.zip" -o bun.zip
echo "$sum  bun.zip" | shasum -a 256 -c -
unzip -q bun.zip
echo "$PWD/bun-$target" >> "$GITHUB_PATH"
rustup target add aarch64-apple-darwin
