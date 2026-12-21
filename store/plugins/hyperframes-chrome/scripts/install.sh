set -eu
PATH="$HOME/.local/share/mise/shims:$HOME/.bun/bin:$PATH"
HYPERFRAMES_NO_TELEMETRY=1 HYPERFRAMES_NO_UPDATE_CHECK=1 hyperframes browser ensure
HYPERFRAMES_NO_TELEMETRY=1 hyperframes browser path
