set -eu
set -o pipefail
curl --proto '=https' --proto-redir '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --no-modify-path --default-toolchain none
"$HOME/.cargo/bin/rustup" --version
