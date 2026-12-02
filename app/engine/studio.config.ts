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
        tsconfig: {
            compilerOptions: { types: ['bun', 'bun-types/test-globals'] },
            reason: 'bun test puts describe, test, expect and vi in scope of a test file',
        },
        roots: {
            __tests__:
                'the tests of the entry, beside it at the root of the face, since every folder of the tree keeps the path it has',
            guests: 'the guest programs `make guests` builds for the Go engine to embed, a build output kept out of git',
        },
    },
});
