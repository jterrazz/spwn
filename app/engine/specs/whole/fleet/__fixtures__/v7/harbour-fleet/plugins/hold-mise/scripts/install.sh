#!/bin/bash
set -eu
bin="$HOME/.local/bin"
mise install -y
eval "$(mise activate bash --shims)"
mkdir -p "$bin"
corepack enable --install-directory "$bin"
for one in pnpm pnpx; do
  rm -f "$bin/$one"
  printf '#!/bin/sh\nexec corepack %s "$@"\n' "$one" > "$bin/$one"
  chmod 755 "$bin/$one"
done
