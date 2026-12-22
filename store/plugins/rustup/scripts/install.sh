set -eu
base="$HOME/.cargo"
tool="$base/bin/rustup"
runs() { [ -f "$1" ] && [ -s "$1" ] && [ -x "$1" ]; }
lacks=
for name in cargo rustc; do
    [ -x "$base/bin/$name" ] || lacks="${lacks:-$name}"
done
if runs "$tool" && [ -z "$lacks" ]; then
    exit 0
fi
all=
count=0
for name in bin/rustup bin/rustc bin/rustdoc bin/cargo bin/rust-lldb bin/rust-gdb bin/rust-gdbgui bin/rls bin/cargo-clippy bin/clippy-driver bin/cargo-miri bin/rustfmt bin/cargo-fmt bin/rust-analyzer env env.fish env.nu env.tcsh env.xsh; do
    path="$base/$name"
    if [ -e "$path" ] || [ -L "$path" ]; then
        all="${all:+$all, }$path"
        count=$((count + 1))
    fi
done
if [ "$count" -gt 1 ]; then
    echo "rustup: its installer would replace $all: move them aside, then plan again" >&2
    exit 1
fi
if [ "$count" = 1 ] && [ "$all" = "$tool" ] && runs "$tool"; then
    echo "rustup: $tool is there without $lacks: move that file aside, then plan again" >&2
    exit 1
fi
if [ "$count" = 1 ]; then
    echo "rustup: its installer would replace $all: move it aside, then plan again" >&2
    exit 1
fi
export CARGO_HOME="$base" RUSTUP_HOME="$HOME/.rustup"
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
curl --proto '=https' --proto-redir '=https' --tlsv1.2 -sSf --connect-timeout 20 --max-time 120 --max-filesize 1048576 https://sh.rustup.rs -o "$d/install.sh" || { s=$?; echo "rustup: https://sh.rustup.rs could not be fetched whole within 2 minutes and 1 MiB" >&2; exit "$s"; }
sh "$d/install.sh" -y --no-modify-path --default-toolchain none
"$HOME/.cargo/bin/rustup" --version
