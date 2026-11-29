#!/usr/bin/env bash
# invariant: VIEW ONLY. This places today's trees under __legacy__/ so the final top level can be seen on a branch
# that is never merged and does not build: no path that names a moved tree is rewritten (go.work, the Makefile, the
# workflows, the quality configuration, the `today:` lists of the skeleton). The real move is one scripted commit of
# the quiet window, after the old `spwn` binary is deleted, and it leaves out what that deletion removes.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

mkdir -p __legacy__/apps __legacy__/specs
git mv machines packages catalog docker __legacy__/
git mv apps/cli apps/gate __legacy__/apps/
git mv specs/cli specs/package.json specs/studio.config.ts specs/tsconfig.json specs/vitest.config.ts __legacy__/specs/

echo "under __legacy__/: $(git ls-files __legacy__ | wc -l | tr -d ' ') files"
