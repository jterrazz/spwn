#!/bin/bash
set -euo pipefail

cd "$RUNNER_TEMP"
curl -fsSL --retry 3 --proto '=https' https://static.crates.io/crates/rsign2/rsign2-0.7.0.crate -o rsign.crate
echo 'f9e4aca335dbb0c7610a40c93f38bf1d307c72b6705a433825282696cf6b8814  rsign.crate' | shasum -a 256 -c -
tar -xzf rsign.crate
test -s rsign2-0.7.0/Cargo.lock
cargo install --locked --path rsign2-0.7.0 --root "$RUNNER_TEMP/rsign"
cd rsign/bin
shasum -a 256 rsign > rsign.sha256
