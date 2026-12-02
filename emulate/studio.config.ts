import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'bun',
    presets: [test({ runner: 'bun' })],
    typescript: {
        knip: {
            entry: {
                'src/shim.ts':
                    'the program every name of a world of fake programs on the PATH runs, by its path',
                'specs/__setup__/generate.ts':
                    "the script `make emulate-reference` runs: it writes the emulator's reference from its cases",
                'specs/oracle/engine/__setup__/own-tart.ts':
                    "the engine's own tart in a fleet a story owns, built as a program and run by the engine at its place",
            },
        },
        tsconfig: {
            compilerOptions: { types: ['bun', 'bun-types/test-globals'] },
            reason: "the emulator's tests run on bun test, whose globals it declares, as the specs member does",
        },
    },
});
