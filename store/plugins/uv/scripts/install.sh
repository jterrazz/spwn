set -eu
bin="$HOME/.local/bin"
found=0
for tool in "$bin/uv" "$bin/uvx"; do
    if [ -f "$tool" ] && [ -s "$tool" ] && [ -x "$tool" ]; then
        found=$((found + 1))
    elif [ -e "$tool" ] || [ -L "$tool" ]; then
        echo "uv: check the existing $tool before installing" >&2
        exit 1
    fi
done
case "$found" in
    2) exit 0 ;;
    1) echo "uv: check $bin, which holds only one of uv and uvx" >&2; exit 1 ;;
esac
export UV_INSTALL_DIR="$bin"
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
curl --proto '=https' --proto-redir '=https' --tlsv1.2 -LsSf https://astral.sh/uv/install.sh -o "$d/install.sh"
UV_NO_MODIFY_PATH=1 sh "$d/install.sh"
"$HOME/.local/bin/uv" --version
