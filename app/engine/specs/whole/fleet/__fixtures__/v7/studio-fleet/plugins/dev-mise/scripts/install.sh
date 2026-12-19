#!/bin/bash
set -eu
mise install -y
eval "$(mise activate bash --shims)"
mkdir -p "$HOME/.local/bin"
corepack enable --install-directory "$HOME/.local/bin"
rm -f "$HOME/.local/bin/pnpm" "$HOME/.local/bin/pnpx"
printf '#!/bin/sh\nexec corepack pnpm "$@"\n' > "$HOME/.local/bin/pnpm"
printf '#!/bin/sh\nexec corepack pnpx "$@"\n' > "$HOME/.local/bin/pnpx"
chmod 755 "$HOME/.local/bin/pnpm" "$HOME/.local/bin/pnpx"
