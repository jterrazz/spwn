set -eu
cache="$HOME/.cache/hyperframes/chrome"
for shell in "$cache"/chrome-headless-shell/*/chrome-headless-shell-*/chrome-headless-shell; do
    if [ -f "$shell" ] && [ -s "$shell" ] && [ -x "$shell" ]; then
        exit 0
    fi
done
if { [ -e "$cache" ] || [ -L "$cache" ]; } && [ ! -d "$cache" ]; then
    echo "hyperframes: $cache is no folder: move it aside, then plan again" >&2
    exit 1
fi
PATH="$HOME/.local/share/mise/shims:$HOME/.bun/bin:$PATH"
HYPERFRAMES_NO_TELEMETRY=1 HYPERFRAMES_NO_UPDATE_CHECK=1 hyperframes browser ensure
HYPERFRAMES_NO_TELEMETRY=1 hyperframes browser path
