import { sound } from '../__fixtures__/sound.ts';
import { anatomy } from '../__setup__/anatomy.ts';
import { said } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { configuredKept } from './__fixtures__/configured.ts';
import { nounsKept } from './__fixtures__/nouns.ts';
import { rootKept } from './__fixtures__/root.ts';

const none = { breaks: '', patch: {}, says: [] };

describe('kept', () => {
    test.each(['K-01', 'K-02', 'K-05'])(
        '%s leaves alone the adapter of the home, the brick of the configuration, the residue of the cut, a proof and a plugin',
        (rule) => {
            // Given - the sound tree with each place the rules of the configuration let name the environment or a root
            const files = { ...sound(), ...configuredKept };

            // Then - the rule says nothing of it
            expect(said(rules, files, { ...none, rule })).toStrictEqual([]);
        },
    );

    test.each(['W-01', 'W-04'])(
        "%s leaves alone the port's files, a line told to the owner, the manifest's word, the link's agent and a proof",
        (rule) => {
            // Given - the sound tree with each place the rules of root and of the agent let spell them
            const files = { ...sound(), ...rootKept };

            // Then - the rule says nothing of it
            expect(said(rules, files, { ...none, rule })).toStrictEqual([]);
        },
    );

    test('the rule of the nouns leaves alone a call under the name of a brick of the kernel, of a brick it needs or of the brick itself, and a noun two bricks share when one needs the other', () => {
        // Given - the sound tree where the machine and the image give calls under `machines` and the image and the setting under `images`, each pair one needing the other, the image a call under the kernel's `call`, the setting one under `machine`, which it needs, and one under its own name
        const files = { ...sound(), ...nounsKept };

        // Then - the rule says nothing of it
        expect(said(rules, files, { ...none, rule: 'V-02' })).toStrictEqual([]);
    });

    test('a file of Go in a brick is no longer left to the oracle by the anatomy', () => {
        // Given - the sound tree with a Go file where the anatomy knows no folder
        const files = { ...sound(), 'primitives/board/helpers/x.go': 'package helpers\n' };

        // Then - the anatomy of the TypeScript judges it as any other name
        expect(said(rules, files, { ...none, rule: anatomy.id })).toStrictEqual([
            'primitives/board/helpers: not a name of the anatomy',
        ]);
    });
});
