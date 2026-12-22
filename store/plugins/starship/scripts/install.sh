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
curl --proto '=https' --proto-redir '=https' -fsSL --connect-timeout 20 --max-time 120 --max-filesize 1048576 https://starship.rs/install.sh -o "$d/install.sh" || { s=$?; echo "starship: https://starship.rs/install.sh could not be fetched whole within 2 minutes and 1 MiB" >&2; exit "$s"; }
mkdir -p "$HOME/.local/bin"
sh "$d/install.sh" -y -b "$HOME/.local/bin"
