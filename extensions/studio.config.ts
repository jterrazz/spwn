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
            reason: "the extensions' tests run on bun test, whose globals it declares, as app/engine does",
        },
        roots: {
            accounts: 'an extension: sign a machine in to the services its tools need',
            activity: 'an extension: see how hard a machine works, now and over the last hours',
            automations:
                'an extension: see what a machine runs with no window, and remove what should not',
            awake: 'an extension: keep a machine from sleeping while work runs on it, and say when it is kept',
            bridge: 'an extension: show a service of the host inside the closed place an agent works in, as an ordinary command',
            design: 'an extension: hold the design of a project, its marks, its values, and the pages that show them',
            example:
                'an extension: the smallest one that gives one of everything, which the proofs of the core use',
            ports: 'an extension: see what listens on a machine, and share a port beyond it',
            servers:
                'an extension: make a machine a server, one that is kept, reached from outside and brought back when it stops',
            specbook:
                'an extension: read the specifications of a project, what each one says, and where each line is proved',
            storage:
                'an extension: see what a machine keeps, free what it can rebuild, and erase or move what This Mac keeps',
        },
    },
});
