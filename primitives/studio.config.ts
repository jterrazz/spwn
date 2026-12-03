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
            journal:
                'a primitive: what happened, one line per act, kept and read back by time and by subject',
            library:
                "a primitive: the three sources of the Library read as one tree, the owner's files, what ships, and the shared sources this Mac follows",
            quality: 'a primitive: the rule engine a repository is judged by',
        },
    },
});
