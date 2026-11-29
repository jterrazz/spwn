#!/usr/bin/env bash
# invariant: this places under __legacy__/ every tree MIGRATION.md lists that is still in the repository, with
# `git mv`, and rewrites nothing: what must follow in the same commit is the list in MIGRATION.md. It is run once,
# at the quiet window, after the old `spwn` binary is deleted; what that deletion removes is gone by then.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

place() {
    local into="$1" tree
    shift
    mkdir -p "$into"
    for tree in "$@"; do
        if [ -e "$tree" ]; then
            git mv "$tree" "$into/"
        fi
    done
}

place __legacy__ machines packages catalog docker
place __legacy__/apps apps/cli apps/gate
place __legacy__/specs specs/cli specs/package.json specs/studio.config.ts specs/tsconfig.json specs/vitest.config.ts

echo "under __legacy__/: $(git ls-files __legacy__ | wc -l | tr -d ' ') files"
