import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'bun',
    presets: [test({ runner: 'bun' })],
    typescript: {
        knip: {
            entry: {
                'src/linux/__tests__/__fixtures__/folder.ts':
                    'a subject a box runs by its path, which asks the bind check of the folder it is given',
                'src/linux/__tests__/__fixtures__/opens.ts':
                    'a program a test starts by its path in a listing folder, which asks for a box',
                'src/linux/__tests__/__fixtures__/listen.ts':
                    "a subject a box runs by its path, which listens on the box's own loopback",
            },
        },
        roots: {
            native: 'the init a box starts its subject under, in Rust, built by make real alone',
        },
        tsconfig: {
            compilerOptions: { types: ['bun', 'bun-types/test-globals'] },
            reason: "the sandbox's tests run on bun test, whose globals it declares, as the specs member does",
        },
    },
});
