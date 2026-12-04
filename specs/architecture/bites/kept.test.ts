import { sound } from '../__fixtures__/sound.ts';
import { said } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { configuredKept } from './__fixtures__/configured.ts';
import { rootKept } from './__fixtures__/root.ts';
import { specifiedApart, specifiedKept } from './__fixtures__/specified.ts';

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

    test('E-03 leaves alone a failure an extension declares by the API, and one a proof compares in parentheses', () => {
        // Given - the sound tree with an extension's call that lists its own failure, and the kernel's compared
        const files = { ...sound(), ...specifiedApart };

        // Then - the rule of the declared outcomes says nothing of them
        expect(said(rules, files, { ...none, rule: 'E-03' })).toStrictEqual([]);
    });

    test('E-03 leaves alone a failure a proof asserts by its code, and one a proof names by its .code', () => {
        // Given - the sound tree with a call that lists two failures, each ended in by a proof
        const files = { ...sound(), ...specifiedKept };

        // Then - the rule of the declared outcomes says nothing of them
        expect(said(rules, files, { ...none, rule: 'E-03' })).toStrictEqual([]);
    });
});
