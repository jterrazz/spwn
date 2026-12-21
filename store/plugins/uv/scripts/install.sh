set -eu
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
curl --proto '=https' --proto-redir '=https' --tlsv1.2 -LsSf https://astral.sh/uv/install.sh -o "$d/install.sh"
UV_NO_MODIFY_PATH=1 sh "$d/install.sh"
"$HOME/.local/bin/uv" --version
