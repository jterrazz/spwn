#!/bin/bash
set -eu
{ { crontab -l 2>/dev/null || true; } | { grep -vF '/.local/bin/development-prune' || true; }; echo '17 * * * * $HOME/.local/bin/development-prune'; } | crontab -
[ -e "$HOME/spwn-gates" ] || ln -s /gates/spwn-gates "$HOME/spwn-gates"
echo PROVISIONED
