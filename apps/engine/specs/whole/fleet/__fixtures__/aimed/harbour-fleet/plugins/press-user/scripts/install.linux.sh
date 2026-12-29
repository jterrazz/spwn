#!/bin/bash
set -eu
{ { crontab -l 2>/dev/null || true; } | { grep -vF '/.local/bin/ink-sweep' || true; }; echo "42 * * * * \$HOME/.local/bin/ink-sweep"; } | crontab -
[ -e "$HOME/proofs" ] || ln -s /plates/proofs "$HOME/proofs"
echo INKED
