set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
curl --proto '=https' --proto-redir '=https' -fsSL https://starship.rs/install.sh -o "$d/install.sh"
mkdir -p "$HOME/.local/bin"
sh "$d/install.sh" -y -b "$HOME/.local/bin"
