set -eu
base="$HOME/.bun"
tool="$base/bin/bun"
if [ -f "$tool" ] && [ -s "$tool" ] && [ -x "$tool" ]; then
    exit 0
fi
for path in "$base" "$base/bin" "$tool"; do
    if { [ -e "$path" ] || [ -L "$path" ]; } && { [ "$path" = "$tool" ] || [ ! -d "$path" ]; }; then
        echo "bun: $path is in the way and is no Bun that runs: move it aside, then plan again" >&2
        exit 1
    fi
done
export BUN_INSTALL="$base"
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
curl --proto '=https' --proto-redir '=https' --tlsv1.2 -fsSL https://bun.sh/install -o "$d/install"
SHELL=/bin/sh bash "$d/install"
"$HOME/.bun/bin/bun" --version
