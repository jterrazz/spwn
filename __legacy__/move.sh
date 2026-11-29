#!/usr/bin/env bash
# invariant: this places under __legacy__/ every tree and every root file of the repository that is not the target,
# with `git mv`, keeping each relative path so the move reads as renames, and rewrites nothing: what is placed here
# is not expected to build. What stays at the root is the target, and what a host requires at a fixed path
# (`.github/`, `LICENSE`, `.gitignore`).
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

place __legacy__ machines packages catalog docker scripts
place __legacy__ package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json go.work go.work.sum Makefile
place __legacy__ studio.config.ts oxlint.config.ts oxfmt.config.ts renovate.json CONTRIBUTING.md CLAUDE.md README.md
place __legacy__ .golangci.yml .goreleaser.yml .npmrc .cargo
place __legacy__/apps apps/cli apps/gate
place __legacy__/specs specs/cli specs/package.json specs/studio.config.ts specs/tsconfig.json specs/vitest.config.ts
place __legacy__/docs docs/_assets docs/decisions docs/guides docs/reference docs/start docs/README.md
place __legacy__/docs/concepts docs/concepts/architecture.md docs/concepts/domain-model.md docs/concepts/gate.md
place __legacy__/docs/concepts docs/concepts/mind.md docs/concepts/physics.md docs/concepts/update-system.md docs/concepts/worlds.md

echo "under __legacy__/: $(git ls-files __legacy__ | wc -l | tr -d ' ') files"
