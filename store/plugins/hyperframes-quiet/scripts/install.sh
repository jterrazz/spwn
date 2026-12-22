set -eu
PATH="$HOME/.local/share/mise/shims:$HOME/.bun/bin:$PATH"
export HYPERFRAMES_CONFIG_DIR="$HOME/.hyperframes"
config="$HYPERFRAMES_CONFIG_DIR/config.json"
if [ -e "$config" ] || [ -L "$config" ]; then
    if [ -f "$config" ] && jq -e '.telemetryEnabled == false' "$config" >/dev/null; then
        exit 0
    fi
    if [ -L "$config" ] || [ ! -f "$config" ] || ! jq -es 'length == 1 and (.[0] | type == "object")' "$config" >/dev/null; then
        echo "hyperframes: check the existing settings in $config" >&2
        exit 1
    fi
fi
HYPERFRAMES_NO_TELEMETRY=1 hyperframes telemetry disable
