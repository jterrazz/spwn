set -eu
base="$HOME/.cargo"
tool="$base/bin/rustup"
if [ -f "$tool" ] && [ -s "$tool" ] && [ -x "$tool" ]; then
    for name in cargo rustc; do
        if [ ! -x "$base/bin/$name" ]; then
            echo "rustup: $tool is there without $name: move that file aside, then plan again" >&2
            exit 1
        fi
    done
    exit 0
fi
for name in rustup rustc rustdoc cargo rust-lldb rust-gdb rust-gdbgui rls cargo-clippy clippy-driver cargo-miri; do
    set -- "$@" "$base/bin/$name"
done
for path in "$@" "$base/env" "$base/env.fish" "$base/env.nu" "$base/env.tcsh" "$base/env.xsh"; do
    if [ -e "$path" ] || [ -L "$path" ]; then
        echo "rustup: its installer would replace $path: move it aside, then plan again" >&2
        exit 1
    fi
done
export CARGO_HOME="$base" RUSTUP_HOME="$HOME/.rustup"
set -o pipefail
curl --proto '=https' --proto-redir '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --no-modify-path --default-toolchain none
"$HOME/.cargo/bin/rustup" --version
