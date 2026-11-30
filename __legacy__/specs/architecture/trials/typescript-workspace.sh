#!/usr/bin/env bash
# value: usage: typescript-workspace.sh <clone of package-typescript> <work dir> [specimen ...]. Trials 3 to 7 against
# value: the toolchain: the control is the toolchain's own monorepo specimen (specs/shapes/monorepo) on the released
# value: pair TYPESCRIPT / TEST below, green before anything is added; each specimen is one copy of it with one thing
# value: added, so what `typescript check` says of the copy is the thing's. No name given runs every specimen.
# value: Logs go to <work dir>/logs/<specimen>-<step>.log.
set -u
TYPESCRIPT=${TYPESCRIPT:-12.4.0}; TEST=${TEST:-19.2.0}
HERE=$(cd "$(dirname "$0")" && pwd)
TOOLCHAIN=$1; W=$2; shift 2; ONLY="$*"
LOGS=$W/logs; mkdir -p "$LOGS"
strip() { sed 's/\x1b\[[0-9;]*m//g'; }
export GIT_AUTHOR_NAME=trial GIT_AUTHOR_EMAIL=trial@example.test GIT_COMMITTER_NAME=trial GIT_COMMITTER_EMAIL=trial@example.test
if [ ! -d "$W/base/node_modules" ]; then
  echo "=== control: the toolchain's monorepo specimen on @jterrazz/typescript $TYPESCRIPT and @jterrazz/test $TEST"
  rm -rf "$W/base"; cp -a "$TOOLCHAIN/specs/shapes/monorepo/__fixtures__/monorepo" "$W/base" && cd "$W/base" || exit 9
  sed -i -E "s#\"@jterrazz/test\": \"[^\"]+\"#\"@jterrazz/test\": \"$TEST\"#; s#\"@jterrazz/typescript\": \"[^\"]+\"#\"@jterrazz/typescript\": \"$TYPESCRIPT\"#" package.json
  git init -q -b main . && git add -A && git commit -q -m "the specimen as the toolchain keeps it"
  npm install > "$LOGS/base-install.log" 2>&1; echo "  \$ npm install -> rc=$?"
  for step in "npx typescript fix" "npm run build" "npx typescript check" "npm test"; do
    $step > "$LOGS/base-$(echo "$step" | tr ' ' '-').log" 2>&1; echo "  \$ $step -> rc=$?"
  done
  git add -A && git commit -q -m "what fix derives"
fi
wanted() { [ -z "${ONLY:-}" ] || echo " $ONLY " | grep -q " $1 "; }
specimen() { echo; echo "=== $1: $2"; rm -rf $W/$1; cp -a $W/base $W/$1; cd $W/$1; LABEL=$1; }
lay() { mkdir -p "$(dirname "$1")"; cat > "$1"; }
workspaces() { node -e 'const fs=require("fs");const p=JSON.parse(fs.readFileSync("package.json","utf8"));p.workspaces=process.argv.slice(1);fs.writeFileSync("package.json",JSON.stringify(p,null,4)+"\n")' "$@"; }
findings() { strip < $1 | awk '/^ RUN /{pass=$0} /✗|error|found:|refus|does not/{ if (pass!=last){print "   " pass; last=pass} print "      " substr($0,1,900)}' | head -${SHOWN:-30}; }
judge() {
  npm install > $LOGS/$LABEL-install.log 2>&1; echo "  \$ npm install -> rc=$?"
  git add -A; git commit -q -m "specimen $LABEL"
  npx typescript fix > $LOGS/$LABEL-fix.log 2>&1; rc=$?; echo "  \$ npx typescript fix -> rc=$rc"; [ $rc = 0 ] || findings $LOGS/$LABEL-fix.log
  git add -A; git commit -q --allow-empty -m "what fix wrote"; git show --stat --format= HEAD | sed 's#^#     fix wrote: #' | head -8
  [ -z "${BUILD:-}" ] || (cd $BUILD && npx typescript build > $LOGS/$LABEL-build.log 2>&1; echo "  \$ ($BUILD) npx typescript build -> rc=$?")
  npx typescript check > $LOGS/$LABEL-check.log 2>&1; rc=$?; echo "  \$ npx typescript check -> rc=$rc"; findings $LOGS/$LABEL-check.log
  strip < $LOGS/$LABEL-check.log | grep -E 'All checks passed|checks? failed|✗ .*(failed|Failed)' | tail -2 | sed 's#^#   #'
}
suite_member() { # suite_member <folder>: a no-kind suite, the specs tree itself, one cli specification with a spec and a document
  lay $1/package.json <<'EOF'
{
    "name": "@specimen/suite",
    "version": "1.0.0",
    "private": true,
    "type": "module",
    "scripts": {
        "test": "vitest --run"
    }
}
EOF
  lay $1/studio.config.ts <<'EOF'
import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    platform: 'node',
    presets: [test()],
    test: {
        projects: {
            cli: {
                include: ['cli/**/*.spec.ts'],
                literate: { include: ['cli/**/*.spec.yaml'], runner: './cli/cli.specification.ts' },
                reason: 'this member IS the specs tree, so its specifications sit at its root, where the derived globs (specs/cli/...) do not look',
            },
        },
    },
    typescript: {
        knip: {
            ignoreBinaries: { echo: 'a system binary, the subject the specimen drives' },
        },
        roots: {
            cli: 'this member IS the specs tree',
        },
    },
});
EOF
  lay $1/cli/cli.specification.ts <<'EOF'
import { specification } from '@jterrazz/test';
import { afterAll } from 'vitest';

export const { cleanup, cli } = await specification.cli('echo');

afterAll(cleanup);
EOF
  lay $1/cli/say/say.spec.ts <<'EOF'
import { describe, expect, test } from 'vitest';

import { cli } from '../cli.specification.js';

describe('say', () => {
    test('says the word it is given', async () => {
        // Given - a word on the command line
        const result = await cli.exec('hello');

        // Then - the word comes back
        expect(result.exitCode).toBe(0);
    });
});
EOF
  lay $1/cli/say/twice.spec.yaml <<'EOF'
description: says two words in the order given
runs:
    - command: hello world
      exit: 0
      stdout: |
          hello world
EOF
}
root_declares() { # root_declares <folder> <reason>: the root settings file, declaring one root beside the spine
  lay studio.config.ts <<EOF
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    typescript: { roots: { $1: '$2' } },
});
EOF
}

if wanted t3c; then
specimen t3c "CONTROL of trial 3: the no-kind suite member at the root specs/, where the reference allows it"
workspaces 'packages/*' specs
suite_member specs
judge
(cd specs && npx vitest --run > $LOGS/$LABEL-vitest.log 2>&1; echo "  \$ (specs) npx vitest --run -> rc=$?"; strip < $LOGS/$LABEL-vitest.log | grep -E 'Test Files|Tests |✓|×|FAIL|Error' | head -8 | sed 's#^#     #')
fi

if wanted t3a; then
specimen t3a "trial 3: the same no-kind suite member at primitives/x/specs/, nothing declared at the root"
workspaces 'packages/*' 'primitives/*/specs'
suite_member primitives/x/specs
judge
(cd primitives/x/specs && npx vitest --run > $LOGS/$LABEL-vitest.log 2>&1; echo "  \$ (primitives/x/specs) npx vitest --run -> rc=$?"; strip < $LOGS/$LABEL-vitest.log | grep -E 'Test Files|Tests |✓|×|FAIL|Error' | head -8 | sed 's#^#     #')
fi

if wanted t3b; then
specimen t3b "trial 3: the same, the root declaring primitives/ as a root beside the spine"
workspaces 'packages/*' 'primitives/*/specs'
suite_member primitives/x/specs
root_declares primitives 'the primitives, each a brick with its own suite'
judge
fi

if wanted t4; then
specimen t4 "trial 4: the root suite's cli project, its literate.include reaching documents outside the member"
workspaces 'packages/*' specs
suite_member specs
sed -i "s#literate: { include: \['cli/\*\*/\*.spec.yaml'\]#literate: { include: ['cli/**/*.spec.yaml', '../primitives/x/specs/**/*.spec.yaml']#" specs/studio.config.ts
grep -n 'literate' specs/studio.config.ts | sed 's#^#     #'
lay primitives/x/specs/say/outside.spec.yaml <<'EOF'
description: a document kept in the brick, outside the member that collects it
runs:
    - command: from the brick
      exit: 0
      stdout: |
          from the brick
EOF
root_declares primitives 'the primitives, each a brick keeping its own story documents'
judge
(cd specs && npx vitest --run --reporter=verbose > $LOGS/$LABEL-vitest.log 2>&1; echo "  \$ (specs) npx vitest --run --reporter=verbose -> rc=$?"; strip < $LOGS/$LABEL-vitest.log | grep -E 'Test Files|Tests |✓|×|FAIL|Error|spec\.' | head -12 | sed 's#^#     #')
(cd specs && npx vitest list > $LOGS/$LABEL-list.log 2>&1; echo "  \$ (specs) npx vitest list -> rc=$?"; strip < $LOGS/$LABEL-list.log | head -8 | sed 's#^#     #')
fi

panel_member() { # panel_member <devDependencies json>
  lay packages/panel/package.json <<EOF
{
    "name": "@specimen/panel",
    "version": "1.0.0",
    "license": "MIT",
    "type": "module",
    "exports": {
        ".": {
            "types": "./dist/index.d.ts",
            "default": "./dist/index.js"
        }
    },
    "files": [
        "dist"
    ],
    "scripts": {
        "build": "typescript build",
        "test": "vitest --run"
    },
    "dependencies": {
        "react": "^19.3.0"
    },
    "devDependencies": $1
}
EOF
  lay packages/panel/studio.config.ts <<'EOF'
import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'react',
    presets: [test()],
});
EOF
  lay packages/panel/src/index.ts <<'EOF'
export { Panel } from './panel';
EOF
  lay packages/panel/src/panel.tsx <<'EOF'
import type { ReactNode } from 'react';

import './reset.css';
import styles from './panel.module.css';

export function Panel({ title }: { title: string }): ReactNode {
    return <section className={styles.panel}>{title}</section>;
}
EOF
  lay packages/panel/src/panel.module.css <<'EOF'
.panel {
    padding: 8px;
}
EOF
  lay packages/panel/src/reset.css <<'EOF'
:root {
    color-scheme: light dark;
}
EOF
}
built() {
  (cd packages/panel && npx typescript build > $LOGS/$LABEL-build.log 2>&1; echo "  \$ (packages/panel) npx typescript build -> rc=$?"; strip < $LOGS/$LABEL-build.log | grep -v -E '^$|^ +at ' | grep -E 'tsdown v|ERROR|plugin|Error:|found:|dist/' | cut -c1-600 | sed -E "s#$W/##g; s#^#     #" | head -14
   echo "  \$ find dist -type f"; find dist -type f 2> /dev/null | sort | sed 's#^#     #'
   echo "  stylesheets in dist: $(find dist -name '*.css' 2> /dev/null | wc -l)"
   echo "  \$ grep -n css dist/*.js"; grep -n -i 'css' dist/*.js 2> /dev/null | cut -c1-300 | head -8 | sed 's#^#     #')
}
if wanted t5a; then
specimen t5a "trial 5: a react library importing a CSS module and a plain stylesheet, no bundler declared"
panel_member '{ "@types/react": "^19.3.0" }'
judge
built
fi
if wanted t5b; then
specimen t5b "trial 5: the same, vite among its devDependencies (the standard then types stylesheet imports)"
panel_member '{ "@types/react": "^19.3.0", "vite": "^8.3.5" }'
judge
built
fi
if wanted t5c; then
specimen t5c "trial 5: the same, the member also installing @tsdown/css, the package the build's guard names"
CSS=$(npm view '@tsdown/css@0.23.1' version 2> /dev/null); [ -n "$CSS" ] || CSS=$(npm view '@tsdown/css' version 2> /dev/null)
echo "  @tsdown/css version taken: $CSS (tsdown $(node -p 'require("./node_modules/tsdown/package.json").version'))"
panel_member "{ \"@tsdown/css\": \"$CSS\", \"@types/react\": \"^19.3.0\", \"vite\": \"^8.3.5\" }"
judge
built
(cd packages/panel && for f in $(find dist -name '*.css' 2> /dev/null); do echo "  \$ cat $f"; cut -c1-300 $f | head -12 | sed 's#^#     #'; done; echo "  \$ cat dist/index.js"; cut -c1-300 dist/index.js 2> /dev/null | head -24 | sed 's#^#     #')
SHOWN=12 judge
fi

go_member() { # go_member <folder>: a Go-only member, a manifest, a settings file, no src/
  lay $1/package.json <<'EOF'
{
    "name": "@specimen/gobrick",
    "version": "1.0.0",
    "private": true,
    "type": "module"
}
EOF
  lay $1/studio.config.ts <<'EOF'
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'cli',
    platform: 'node',
});
EOF
  lay $1/go.mod <<'EOF'
module example.test/gobrick

go 1.27
EOF
  lay $1/brick.go <<'EOF'
// Package gobrick is a brick written in Go alone.
package gobrick

// Name says which brick this is.
func Name() string { return "gobrick" }
EOF
}
if wanted t6a; then
specimen t6a "trial 6: a Go-only member under packages/ (package.json, studio.config.ts as a private cli, go.mod, one .go file, no src/)"
go_member packages/gobrick
judge
(cd packages/gobrick && go build ./... && echo "  \$ (packages/gobrick) go build ./... -> rc=0")
fi
if wanted t6b; then
specimen t6b "trial 6: the same member under primitives/, a workspace root that is not on the spine, nothing declared"
workspaces 'packages/*' 'primitives/*'
go_member primitives/gobrick
judge
fi
if wanted t6c; then
specimen t6c "trial 6: the same, the root declaring primitives/"
workspaces 'packages/*' 'primitives/*'
go_member primitives/gobrick
root_declares primitives 'the primitives, each a brick'
judge
fi
if wanted t6d; then
specimen t6d "trial 6: the Go-only member declaring no kind (platform alone)"
go_member packages/gobrick
sed -i "/kind: 'cli',/d" packages/gobrick/studio.config.ts
judge
fi

if wanted t7a; then
specimen t7a "trial 7: the Go brick of go-brick.sh (contract/, internal/{domain,application,infrastructure}, board.port.go) as a member, nothing declared"
go_member packages/board
rm packages/board/brick.go packages/board/go.mod
bash "$HERE/go-brick.sh" packages/board
find packages/board -type f | sort | sed 's#^#     #'
judge
fi
if wanted t7b; then
specimen t7b "trial 7: the same, the member declaring contract/ and internal/ as its roots"
go_member packages/board
rm packages/board/brick.go packages/board/go.mod
bash "$HERE/go-brick.sh" packages/board
lay packages/board/studio.config.ts <<'EOF'
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'cli',
    platform: 'node',
    typescript: {
        roots: {
            contract: 'the only door of the brick, what another brick may import',
            internal: 'the inside of the brick: domain, application, infrastructure',
        },
    },
});
EOF
judge
fi
if wanted t7d; then
specimen t7d "CONTROL of trial 7: the Go brick with roots declared, plus one Go file under a grab-bag name (does the Names pass read .go names at all)"
go_member packages/board
rm packages/board/brick.go packages/board/go.mod
bash "$HERE/go-brick.sh" packages/board
sed -i "s#platform: 'node',#platform: 'node',\n    typescript: { roots: { contract: 'the only door of the brick', internal: 'the inside of the brick' } },#" packages/board/studio.config.ts
printf 'package application\n\n// Twice doubles.\nfunc Twice(n int) int { return n * 2 }\n' > packages/board/internal/application/utils.go
mkdir -p packages/board/internal/helpers && printf '// Package helpers holds whatever nobody placed.\npackage helpers\n\n// One is one.\nfunc One() int { return 1 }\n' > packages/board/internal/helpers/one.go
judge
fi
hex_member() {
lay packages/hex/package.json <<'EOF'
{
    "name": "@specimen/hex",
    "version": "1.0.0",
    "license": "MIT",
    "type": "module",
    "exports": {
        ".": {
            "types": "./dist/index.d.ts",
            "default": "./dist/index.js"
        }
    },
    "files": [
        "dist"
    ],
    "scripts": {
        "build": "typescript build",
        "test": "vitest --run"
    }
}
EOF
lay packages/hex/studio.config.ts <<'EOF'
import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'node',
    presets: [test()],
});
EOF
lay packages/hex/src/contract/message.ts <<'EOF'
export interface Message {
    channel: string;
    text: string;
}
EOF
lay packages/hex/src/domain/valid.ts <<'EOF'
import type { Message } from '../contract/message.js';

export function isValid(message: Message): boolean {
    return message.channel !== '' && message.text !== '';
}
EOF
lay packages/hex/src/application/ports/board.port.ts <<'EOF'
import type { Message } from '../../contract/message.js';

export interface BoardPort {
    append: (message: Message) => void;
}
EOF
lay packages/hex/src/application/use-cases/post.ts <<'EOF'
import type { Message } from '../../contract/message.js';
import { isValid } from '../../domain/valid.js';
import type { BoardPort } from '../ports/board.port.js';

export function post(board: BoardPort, message: Message): boolean {
    if (!isValid(message)) {
        return false;
    }
    board.append(message);
    return true;
}
EOF
lay packages/hex/src/infrastructure/outbound/memory-board.ts <<'EOF'
import type { BoardPort } from '../../application/ports/board.port.js';
import type { Message } from '../../contract/message.js';

export class MemoryBoard implements BoardPort {
    readonly messages: Message[] = [];

    append(message: Message): void {
        this.messages.push(message);
    }
}
EOF
lay packages/hex/src/composition/board.ts <<'EOF'
import { post } from '../application/use-cases/post.js';
import type { Message } from '../contract/message.js';
import { MemoryBoard } from '../infrastructure/outbound/memory-board.js';

export function createBoard(): { post: (message: Message) => boolean } {
    const board = new MemoryBoard();
    return { post: (message) => post(board, message) };
}
EOF
lay packages/hex/src/index.ts <<'EOF'
export { createBoard } from './composition/board.js';
export type { Message } from './contract/message.js';
EOF
}
if wanted t7c; then
specimen t7c "trial 7: a hexagonal TypeScript library whose src/ holds contract/ beside domain/ application/ infrastructure/, a port named board.port.ts, domain/ importing contract/"
hex_member
find packages/hex/src -type f | sort | sed 's#^#     #'
BUILD=packages/hex judge
(cd packages/hex && npx typescript doctor > $LOGS/$LABEL-doctor.log 2>&1; echo "  \$ (packages/hex) npx typescript doctor -> rc=$?"; strip < $LOGS/$LABEL-doctor.log | grep -n -i -E 'hexagonal|contract' | head -8 | cut -c1-300 | sed 's#^#     #')
fi
if wanted t7e; then
specimen t7e "CONTROL of trial 7: the same library, domain/ importing infrastructure/ (does the hexagonal map bite on this tree at all)"
hex_member
lay packages/hex/src/domain/valid.ts <<'EOF'
import type { Message } from '../contract/message.js';
import { MemoryBoard } from '../infrastructure/outbound/memory-board.js';

export function isValid(message: Message): boolean {
    return new MemoryBoard().messages.length === 0 && message.channel !== '' && message.text !== '';
}
EOF
BUILD=packages/hex judge
fi
if wanted t7g; then
specimen t7g "trial 7: the same library, contract/ importing domain/ (is contract/ a layer the map knows, in either direction)"
hex_member
lay packages/hex/src/contract/message.ts <<'EOF'
import { isValid } from '../domain/valid.js';

export interface Message {
    channel: string;
    text: string;
}

export function accepts(message: Message): boolean {
    return isValid(message);
}
EOF
BUILD=packages/hex judge
fi
echo; echo "done"
