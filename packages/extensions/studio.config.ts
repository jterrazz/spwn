import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

import { brickLayers } from '../../specs/architecture/__setup__/layers.ts';

export default defineConfig({
    kind: 'library',
    platform: 'bun',
    presets: [test({ runner: 'bun' })],
    typescript: {
        architecture: { layers: brickLayers('[^/]+') },
        tsconfig: {
            compilerOptions: { types: ['bun', 'bun-types/test-globals'] },
            reason: "the extensions' tests run on bun test, whose globals it declares, as apps/engine does",
        },
        roots: {
            accounts: 'an extension: sign a machine in to the services its tools need',
            activity: 'an extension: see how hard a machine works, now and over the last hours',
            automations:
                'an extension: see what runs on a Mac with no window, and remove it from a guest Mac',
            awake: 'an extension: keep a Mac from sleeping when idle for a set time, and say when it is kept',
            example:
                'an extension: the smallest one that gives one of everything, which the proofs of the core use',
            ports: 'an extension: see what listens on a machine, and share a port beyond it',
            servers:
                'an extension: mark a machine as a server, and check that it answers each time its servers are listed',
            storage:
                'an extension: see what a machine keeps, free what it can rebuild, and erase or move what the home of the machine keeps',
        },
    },
});
