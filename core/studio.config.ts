import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

import { brickLayers } from '../specs/architecture/__setup__/layers.ts';

export default defineConfig({
    kind: 'library',
    platform: 'bun',
    presets: [test({ runner: 'bun' })],
    typescript: {
        architecture: { layers: brickLayers('[^/]+/[^/]+') },
        knip: {
            entry: {
                'engine/system/specs/system/__setup__/escaping.ts':
                    "the process the system's escaped-child test spawns, so the descriptors it counts are the engine's alone, imported by no module",
            },
        },
        tsconfig: {
            compilerOptions: { types: ['bun', 'bun-types/test-globals'] },
            reason: "core's tests run on bun test, whose globals it declares, as app/engine does",
        },
        roots: {
            agent: 'the Agent space: an agent, placed on a machine',
            engine: 'the engine: what runs under the three spaces, holds the parts, and names no brick of a space',
            extension: 'THE API: the one surface an extension imports',
            kernel: 'the vocabulary every contract speaks, and the machinery that derives a program from it',
            machine: 'the Machine space: the machine, its settings, its Machinefile, its overview',
            os: 'the OS space: what composes primitives, machines and agents',
            plugin: 'the plugin API: the manifest a plugin of the store is, and what its code is written with',
        },
    },
});
