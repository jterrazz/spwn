#!/bin/bash
set -euo pipefail

cd "$RUNNER_TEMP"
curl -fsSL --retry 3 --proto '=https' https://static.crates.io/crates/rsign2/rsign2-0.6.7.crate -o rsign.crate
echo '8d782ff513d21d337d3bcc2db62d0ea494e2e1b761e3c5678f60660d343a79f5  rsign.crate' | shasum -a 256 -c -
tar -xzf rsign.crate
test -s rsign2-0.6.7/Cargo.lock
cargo install --locked --path rsign2-0.6.7 --root "$RUNNER_TEMP/rsign"
cd rsign/bin
shasum -a 256 rsign > rsign.sha256
