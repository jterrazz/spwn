import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

import { brickLayers } from '../specs/architecture/__setup__/layers.ts';

export default defineConfig({
    kind: 'library',
    platform: 'bun',
    presets: [test({ runner: 'bun' })],
    typescript: {
        architecture: { layers: brickLayers('[^/]+') },
        tsconfig: {
            compilerOptions: { types: ['bun', 'bun-types/test-globals'] },
            reason: "the primitives' tests run on bun test, whose globals it declares, as app/engine does",
        },
        roots: {
            journal: 'a primitive: what happened, one line per act, kept and read back by time',
            library:
                'a primitive declared and not ported yet: the library of sources, which T3-PRIM-1 ports, so the folder holds no TypeScript',
            quality: 'a primitive: the rule engine a repository is judged by',
        },
    },
});
