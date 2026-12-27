set -eu
PATH="$HOME/.local/share/mise/shims:$HOME/.bun/bin:$PATH"
export HYPERFRAMES_CONFIG_DIR="$HOME/.hyperframes"
config="$HYPERFRAMES_CONFIG_DIR/config.json"
if [ -e "$config" ] || [ -L "$config" ]; then
    if ! command -v jq >/dev/null; then
        echo "hyperframes: jq is not on the PATH: install it, then plan again" >&2
        exit 1
    fi
    if [ -f "$config" ] && jq -e '.telemetryEnabled == false' "$config" >/dev/null; then
        exit 0
    fi
    if [ -L "$config" ] || [ ! -f "$config" ] || ! jq -es 'length == 1 and (.[0] | type == "object")' "$config" >/dev/null; then
        echo "hyperframes: $config is a link or cannot be read as settings: turn telemetry off in it or move it aside, then plan again" >&2
        exit 1
    fi
fi
HYPERFRAMES_NO_TELEMETRY=1 hyperframes telemetry disable
