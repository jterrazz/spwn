#!/bin/bash
set -euo pipefail

tools=$(mktemp -d "$RUNNER_TEMP/gitleaks.XXXXXX")
cd "$tools"
curl -fsSL --retry 3 --proto '=https' https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_arm64.tar.gz -o gitleaks.tar.gz
echo 'e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080  gitleaks.tar.gz' | shasum -a 256 -c -
tar -xzf gitleaks.tar.gz gitleaks
echo "$tools" >> "$GITHUB_PATH"
