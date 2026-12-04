import { sound } from '../__fixtures__/sound.ts';
import { said } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { configuredKept } from './__fixtures__/configured.ts';
import { outlinedExtension, thinFace } from './__fixtures__/faced.ts';
import { readableKept } from './__fixtures__/readable.ts';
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

    test.each([
        [
            'D-02',
            'an outline extension that keeps the file of its API beside its manifest',
            outlinedExtension,
        ],
        [
            'D-05',
            'a face that imports a display and asks the runtime by node:, and its composition that imports the shell',
            thinFace,
        ],
        [
            'E-03',
            'a failure an extension declares by the API, and one a proof compares in parentheses',
            specifiedApart,
        ],
        [
            'E-03',
            'a failure a proof asserts by its code, and one a proof names by its .code',
            specifiedKept,
        ],
        [
            'E-06',
            'a failure of a contract, its copy in the specimen, and findings whose sentence is written or relayed',
            readableKept,
        ],
    ])('%s leaves alone %s', (rule, _what, kept) => {
        // Given - the sound tree with what the rule lets be
        const files = { ...sound(), ...kept };

        // Then - the rule says nothing of it
        expect(said(rules, files, { ...none, rule })).toStrictEqual([]);
    });
});
