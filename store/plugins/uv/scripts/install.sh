set -eu
bin="$HOME/.local/bin"
there=
missing=
for tool in "$bin/uv" "$bin/uvx"; do
    if [ -f "$tool" ] && [ -s "$tool" ] && [ -x "$tool" ]; then
        there=$tool
    elif [ -e "$tool" ] || [ -L "$tool" ]; then
        echo "uv: $tool is in the way and is no program that runs: move it aside, then plan again" >&2
        exit 1
    else
        missing=${tool##*/}
    fi
done
if [ -n "$there" ] && [ -n "$missing" ]; then
    echo "uv: $there is there without $missing: move that file aside, then plan again" >&2
    exit 1
fi
[ -z "$there" ] || exit 0
export UV_INSTALL_DIR="$bin"
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
curl --proto '=https' --proto-redir '=https' --tlsv1.2 -LsSf https://astral.sh/uv/install.sh -o "$d/install.sh"
UV_NO_MODIFY_PATH=1 sh "$d/install.sh"
"$HOME/.local/bin/uv" --version
