import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

import { brickLayers } from '../specs/architecture/__setup__/layers.ts';

export default defineConfig({
    kind: 'library',
    platform: 'bun',
    presets: [test({ runner: 'bun' })],
    typescript: {
        architecture: { layers: brickLayers('[^/]+/[^/]+') },
        tsconfig: {
            compilerOptions: { types: ['bun', 'bun-types/test-globals'] },
            reason: "the store's tests run on bun test, whose globals it declares, as apps/engine does",
        },
        roots: {
            agents: 'the domain of agents: the agents and the teams it carries, declared and not ported yet, so the folder holds no TypeScript',
            machines:
                'the domain of machines: the images, plugins, packs, templates and Machinefiles, and the effect of the few plugins whose setting needs a procedure',
        },
    },
});
