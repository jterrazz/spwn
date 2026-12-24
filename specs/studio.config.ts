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
                'adapters/ssh2/__setup__/marked.ts':
                    'the first thing run.sh runs: whether the guest is marked, before any container or sshd',
                'adapters/ssh2/__setup__/settle.ts':
                    'the harness of the ssh transport as a program, which compiled.guest.test.ts builds with bun build --compile and runs',
                'stories/__setup__/run.ts':
                    'the report of the command line stories, which `make cli-stories` runs after the stories',
                'extensions/adapters/__setup__/generate.ts':
                    'the writer of specs/extensions/adapters/adapters.txt `make generate` runs, the matrix of where each extension applies',
                'extensions/manifest/__setup__/generate.ts':
                    'the writer of every extension.yaml `make generate` runs, each from the value of its extension',
                'architecture/surface/__setup__/generate.ts':
                    'the writer of the two api.txt `make generate` runs',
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
            emulated:
                'the emulated kernel held to its cases and to the real one of a guest, by verb and by drawn sequence',
            shipped:
                'the check that a program built to ship carries no seam of a proof, read from its bundler metafile',
            stories:
                'the lists of the stories of the command line, the ones that pass and the ones parked for a later space, held to the run and to the calls',
            workspace: 'the proofs of the workspace itself: the one Bun every target runs',
        },
    },
});
