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
            board: 'a primitive: channels of messages kept in a project folder, posted and read by people and agents alike',
            'design-system':
                'a primitive: the tokens and the contract of one family of shapes, from which every theme is generated',
            flow: 'a primitive: steps that run in order without a person, each one resumable, over a project folder',
            journal:
                'a primitive: what happened, one line per act, kept and read back by time and by subject',
            library:
                'a primitive: the three sources of the Library read as one tree, the owner files, what ships, and the shared sources',
            quality:
                'a primitive: the rule engine a repository is judged by, a rule as a row of a catalogue',
            spec: 'a primitive: the specification kinds, their runner and their lint rules',
        },
    },
});
