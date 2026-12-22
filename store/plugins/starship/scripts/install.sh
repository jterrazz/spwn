set -eu
tool="$HOME/.local/bin/starship"
if [ -f "$tool" ] && [ -s "$tool" ] && [ -x "$tool" ]; then
    exit 0
fi
if [ -e "$tool" ] || [ -L "$tool" ]; then
    echo "starship: $tool is in the way and is no Starship that runs: move it aside, then plan again" >&2
    exit 1
fi
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
curl --proto '=https' --proto-redir '=https' -fsSL https://starship.rs/install.sh -o "$d/install.sh"
mkdir -p "$HOME/.local/bin"
sh "$d/install.sh" -y -b "$HOME/.local/bin"
