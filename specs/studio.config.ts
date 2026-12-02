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
                    'the first thing run.sh runs: whether the guest is marked, before any container or sshd; deleted when T1-LINK lands',
                'port/ssh-settle/__setup__/settle.ts':
                    'the harness of lot T0-SSH as a program, which compiled.guest.test.ts builds with bun build --compile and runs; deleted when T1-LINK lands',
                'port/__setup__/stories-run.ts':
                    'the report of the command line stories run on the TypeScript program, which `make port-stories` runs after the stories',
                'port/__setup__/layer-run.ts':
                    'the answer to whether a zone meets the gate of a layer, which `make port-layer` runs',
                'port/__setup__/plan.ts':
                    'the generator `make port-lots` runs to write lots.txt from the plan and its merges',
                'runner/__setup__/run.ts':
                    'the runner `make run` and the hub run: the gate sharded over the guests, each pass reused by the content of what it read',
                'shipped/__setup__/check.ts':
                    'the check the Makefile runs on every program it builds to ship, with the metafile of its build',
            },
        },
        roots: {
            acceptance: 'the measures on real machines, each a page and the script that attests it',
            adapters: 'the stories of a real adapter, the real sshd among them',
            architecture: 'the rules of the tree, each with the fixtures that prove it bites',
            port: 'the proofs of the port to TypeScript against its Go oracle, deleted with the Go',
            runner: 'the runner of the gate: its suites sharded over the guests, each pass reused by the content of what it read',
            shipped:
                'the check that a program built to ship carries no seam of a proof, read from its bundler metafile',
            systems:
                "the emulator's data the Go oracle reads too: the cases of its programs, what real systems attested, and its ledgers",
            workspace: 'the proofs of the workspace itself: the one Bun every target runs',
        },
    },
});
