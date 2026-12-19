import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'cli',
    platform: 'bun',
    presets: [test({ runner: 'bun' })],
    typescript: {
        commands: {
            'engine.bin.ts': 'the engine, built into its own program by bun build --compile',
        },
        knip: {
            entry: {
                'specs/whole/fleet/__setup__/target.ts':
                    "the judge of the owner's target fleet and the Library's launch jobs, run on demand by `make fleet-target` and `make library-target` and imported by no module",
                'specs/whole/fleet/__setup__/keys.ts':
                    'the one rewrite of lot KEYS (ADR-030): the old keys of every plugin, Machinefile, fixture and ledger case written in the new words, run once by hand and kept as the record of how they were',
            },
        },
        tsconfig: {
            compilerOptions: { types: ['bun', 'bun-types/test-globals'] },
            reason: 'bun test puts describe, test, expect and vi in scope of a test file',
        },
        roots: {
            __tests__:
                'the tests of the entry, beside it at the root of the face, since every folder of the tree keeps the path it has',
        },
    },
});
