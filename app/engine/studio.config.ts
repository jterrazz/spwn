import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'cli',
    platform: 'bun',
    presets: [test()],
    typescript: {
        knip: {
            entry: {
                'main.ts': 'the engine, built into its own program by `bun build --compile`',
            },
        },
        roots: {
            __tests__:
                'the tests of the entry, beside it at the root of the face, since every folder of the tree keeps the path it has',
            guests: 'the guest programs `make oracle-guests` builds for the Go engine to embed, a build output kept out of git',
        },
    },
});
