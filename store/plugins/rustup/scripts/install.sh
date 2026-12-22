set -eu
base="$HOME/.cargo"
tool="$base/bin/rustup"
if [ -f "$tool" ] && [ -s "$tool" ] && [ -x "$tool" ]; then
    exit 0
fi
for path in "$base" "$HOME/.rustup"; do
    if [ -e "$path" ] || [ -L "$path" ]; then
        echo "rustup: check the existing $path before installing" >&2
        exit 1
    fi
done
export CARGO_HOME="$base" RUSTUP_HOME="$HOME/.rustup"
set -o pipefail
curl --proto '=https' --proto-redir '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --no-modify-path --default-toolchain none
"$HOME/.cargo/bin/rustup" --version
