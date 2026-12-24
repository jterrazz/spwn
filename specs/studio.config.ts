import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    platform: 'bun',
    presets: [test({ runner: 'bun' })],
    typescript: {
        tsconfig: {
            compilerOptions: { types: ['bun', 'bun-types/test-globals'] },
            reason: 'bun test puts describe, test, expect and vi in scope of a test file',
        },
        knip: {
            entry: {
                'port/ssh-settle/__setup__/marked.ts':
                    'the first thing run.sh runs: whether the guest is marked, before any container or sshd',
                'port/ssh-settle/__setup__/settle.ts':
                    'the harness of the ssh transport as a program, which compiled.guest.test.ts builds with bun build --compile and runs',
                'port/__setup__/stories-run.ts':
                    'the report of the command line stories run on the TypeScript program, which `make port-stories` runs after the stories',
                'port/__setup__/plan.ts':
                    'the generator `make port-lots` runs to write lots.txt from the plan and its merges',
                'extensions/adapters/__setup__/generate.ts':
                    'the writer of specs/extensions/adapters/adapters.txt `make generate` runs, the matrix of where each extension applies',
                'extensions/manifest/__setup__/generate.ts':
                    'the writer of every extension.yaml `make generate` runs, each from the value of its extension',
                'architecture/surface/__setup__/generate.ts':
                    'the writer of the two api.txt `make generate` runs',
                'port/replay/__setup__/engine.ts':
                    "the engine of the recording's world as a program, which replay.test.ts runs in that world's home",
                'port/replay/__setup__/tart.ts':
                    "the stand-in of the engine's own tart in the recording's world, which world.ts builds with bun build --compile",
                'architecture/toolchain/__setup__/run.ts':
                    'what the lint runs last: the sources its passes left unread, the fixtures typed, and the commits read for secrets',
                'architecture/readiness/__setup__/run.ts':
                    'what `make readiness` runs: every gap left between the tree and a release',
                'architecture/memory/__setup__/released.ts':
                    'the check `make memory-released` runs first in a release build: the stamp of the memory heads the ledger of releases',
                'architecture/ceilings/__setup__/simulated.ts':
                    'the count of the test files that rest on simulated programs, which docs/guides/test.md tells and simulated.test.ts runs',
                'shipped/one/__setup__/one.bin.ts':
                    'the command line and the engine as one program, an experiment one.test.ts runs and measure.sh builds',
                'shipped/__setup__/check.ts':
                    'the check the Makefile runs on every program it builds to ship, with the metafile of its build',
                'shipped/licenses/__setup__/generate.ts':
                    'the writer `make licenses` runs: the licenses of others the app carries, and the tables of their page',
                'shipped/licenses/__setup__/inside.ts':
                    'the reader `make bun-parts` runs: the licenses of the parts inside Bun, from the sources of the version pinned',
                'shipped/weight/__setup__/idle.ts':
                    'the Linux idle budget for a window connected to the engine and its emulated Tart',
                'shipped/weight/__setup__/weight.ts':
                    'the weight gate `make weight` and `make mac-weight` run on the programs built to ship, against budgets.txt',
            },
        },
        roots: {
            acceptance: 'the measures on real machines, each a page and the script that attests it',
            adapters: 'the stories of a real adapter, the real sshd among them',
            architecture: 'the rules of the tree, each with the fixtures that prove it bites',
            port: 'the proofs of the port to TypeScript against its Go oracle, deleted with the Go',
            shipped:
                'the check that a program built to ship carries no seam of a proof, read from its bundler metafile',
            workspace: 'the proofs of the workspace itself: the one Bun every target runs',
        },
    },
});
