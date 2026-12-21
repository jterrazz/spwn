set -eu
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
curl --proto '=https' --proto-redir '=https' --tlsv1.2 -fsSL https://bun.sh/install -o "$d/install"
SHELL=/bin/sh bash "$d/install"
"$HOME/.bun/bin/bun" --version
