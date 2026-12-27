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
            reason: "the store's tests run on bun test, whose globals it declares, as apps/engine does",
        },
        roots: {
            agents: 'a kind of the store: the agents it carries, declared and not ported yet, so the folder holds no TypeScript',
            images: 'a kind of the store: what a machine starts from',
            machinefiles: 'a kind of the store: ready-to-plan computers for individual jobs',
            packs: 'a kind of the store: the plugin packs',
            plugins:
                'a kind of the store: one manifest per plugin, and the effect of the few whose setting needs a procedure',
            teams: 'a kind of the store: the teams it carries, declared and not ported yet, so the folder holds no TypeScript',
            templates: 'a kind of the store: a whole machine to start from',
        },
    },
});
