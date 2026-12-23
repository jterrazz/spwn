import { settled } from '@spwn/test/double';

import { accountsMore, manifest, sound } from '../__fixtures__/sound.ts';
import { said } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { invented } from '../__setup__/rules/private.ts';
import { commandsKept, referencedKept } from './__fixtures__/commands.ts';
import { configuredKept } from './__fixtures__/configured.ts';
import { describedKept, pagedKept } from './__fixtures__/described.ts';
import { outlinedExtension, thinFace } from './__fixtures__/faced.ts';
import { ownersKept } from './__fixtures__/failures.ts';
import { heldKept } from './__fixtures__/held.ts';
import { iconedKept } from './__fixtures__/iconed.ts';
import { nounsKept } from './__fixtures__/nouns.ts';
import { record, recordedAnswer } from './__fixtures__/oldprogram.ts';
import { blockedKept } from './__fixtures__/pages.ts';
import { programsKept } from './__fixtures__/programs.ts';
import { proofsKept } from './__fixtures__/proofs.ts';
import { readableKept } from './__fixtures__/readable.ts';
import { rootKept } from './__fixtures__/root.ts';
import { specifiedApart, specifiedKept } from './__fixtures__/specified.ts';
import { treedKept } from './__fixtures__/treed.ts';

const none = { breaks: '', patch: {}, says: [] };

describe('kept', () => {
    afterEach(settled);

    test.each(['K-01', 'K-02', 'K-05'])(
        '%s leaves alone the adapter of the home, the brick of the configuration, the residue of the cut, a proof and a plugin',
        (rule) => {
            // Given - the sound tree with each place the rules of the configuration let name the environment or a root
            const files = { ...sound(), ...configuredKept };

            // Then - the rule says nothing of it
            expect(said(rules, files, { ...none, rule })).toStrictEqual([]);
        },
    );

    test.each(['T-01', 'T-04', 'T-05', 'T-06'])(
        "%s leaves alone a fake system's path, a suite a marked guest chooses, a table, a stream held whole, a test's own variable, a hook after each test and a browser's wait for an element it draws",
        (rule) => {
            // Given - the sound tree with each form the rules of the proofs let a proof write
            const files = { ...sound(), ...proofsKept };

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

    test('the rule of the system’s programs leaves alone a path, a script that sets its folders and the script of a plugin', () => {
        // Given - the sound tree with each form the rule lets a run take
        const files = { ...sound(), ...programsKept };

        // Then - the rule says nothing of it
        expect(said(rules, files, { ...none, rule: 'W-06' })).toStrictEqual([]);
    });

    test('the rule of the commands leaves alone one shown with its program, a declared failure, a contract and a comment', () => {
        // Given - the sound tree with each form the rule lets a command be shown in
        const files = { ...sound(), ...commandsKept };

        // Then - the rule says nothing of it
        expect(said(rules, files, { ...none, rule: 'I-39' })).toStrictEqual([]);
    });

    test('the rule of the reference leaves alone a command it has, with its options, a value and the words of another program', () => {
        // Given - the sound tree with each form the rule lets a command be shown in
        const files = { ...sound(), ...referencedKept };

        // Then - the rule says nothing of it
        expect(said(rules, files, { ...none, rule: 'I-40' })).toStrictEqual([]);
    });

    test('the rule of the nouns leaves alone a call under the name of a brick of the kernel or of a brick it needs, and a noun two bricks share when one needs the other', () => {
        // Given - the sound tree where the machine and the image give calls under `machines` and the image and the setting under `images`, each pair one needing the other, the image a call under the kernel's `call` and the setting one under `machine`, which it needs
        const files = { ...sound(), ...nounsKept };

        // Then - the rule says nothing of it
        expect(said(rules, files, { ...none, rule: 'V-02' })).toStrictEqual([]);
    });

    test('an extension that ships the kind it declares is refused by no rule of the store', () => {
        // Given - the sound tree with the sign-ins accounts declares and ships
        const files = {
            ...sound(),
            'extensions/accounts/extension.yaml': manifest(
                'accounts',
                accountsMore,
                'kinds:\n    - sign-in\n',
            ),
            'extensions/accounts/store/sign-in/gh.yaml': 'kind: sign-in\n',
            'extensions/accounts/store/sign-in/gh/README.md': '# gh\n',
        };

        // Then - the rule of the entries says nothing of it
        expect(said(rules, files, { ...none, rule: 'S-01' })).toStrictEqual([]);
    });

    test('a record of the memory, declared by a store of the product with its description or with the function that makes it, is held by no gate', () => {
        // Given - the sound tree with a record described in a contract and declared by a store, and one made by a function a store calls
        const files = { ...sound(), ...heldKept };

        // Then - the rule of the held documents says nothing of them
        expect(said(rules, files, { ...none, rule: 'S-13' })).toStrictEqual([]);
    });

    test('a name that only shares words with a refused one is refused by no rule', () => {
        // Given - the sound tree with a page of names each a word more or a word less than the invented one
        const [first = '', ...rest] = invented.split('-');
        const files = {
            ...sound(),
            'docs/guides/machines.md': `${rest.join('-')} ${first} ${invented}s ${invented.replaceAll('-', ' ')}\n`,
        };

        // Then - the rule of the owner's names says nothing of it
        expect(said(rules, files, { ...none, rule: 'I-38' })).toStrictEqual([]);
    });

    test('a proof of the root child may name the guard', () => {
        // Given - the sound tree with a test of the root child that names the guard's path
        const files = {
            ...sound(),
            'core/engine/system/specs/root/host/host.test.ts':
                "export const guard = '/opt/spwn/spwn-supervise';\n",
        };

        // Then - the rule of the guard's one name says nothing of it
        expect(said(rules, files, { ...none, rule: 'I-35' })).toStrictEqual([]);
    });

    test('an outline extension keeps the file of its API beside its manifest', () => {
        // Given - the sound tree with an outline extension that holds its README, its manifest and its extension.ts
        const files = { ...sound(), ...outlinedExtension };

        // Then - the rule of emptiness says nothing of it
        expect(said(rules, files, { ...none, rule: 'D-02' })).toStrictEqual([]);
    });

    test('a face imports a display and asks the runtime by node:, and its composition imports the shell', () => {
        // Given - the sound tree whose window imports a display and node:path, and whose composition imports the shell
        const files = { ...sound(), ...thinFace };

        // Then - the rule of the faces says nothing of it
        expect(said(rules, files, { ...none, rule: 'D-05' })).toStrictEqual([]);
    });

    test('a failure of a contract, its copy in the specimen, and findings whose sentence is written or relayed', () => {
        // Given - the sound tree with a failure, the specimen's copy of it, and four findings that say a text
        const files = { ...sound(), ...readableKept };

        // Then - the rule of the written sentences says nothing of them
        expect(said(rules, files, { ...none, rule: 'E-06' })).toStrictEqual([]);
    });

    test('a failure an extension declares by the API, and one a proof compares in parentheses', () => {
        // Given - the sound tree with an extension's call that lists its own failure, and the kernel's compared
        const files = { ...sound(), ...specifiedApart };

        // Then - the rule of the declared outcomes says nothing of them
        expect(said(rules, files, { ...none, rule: 'E-03' })).toStrictEqual([]);
    });

    test('a failure a proof asserts by its code, one a proof names by its .code, and one among the cases of a test.each', () => {
        // Given - the sound tree with a call that lists three failures, each ended in by a proof
        const files = { ...sound(), ...specifiedKept };

        // Then - the rule of the declared outcomes says nothing of them
        expect(said(rules, files, { ...none, rule: 'E-03' })).toStrictEqual([]);
    });

    test("the oracle's recorded answers that name the old program, and a prose file that quotes one whole", () => {
        // Given - the sound tree with the differential's record and the desktop's recording each keeping such an answer, and two rows that quote them
        const replayed = recordedAnswer.replace('read only', 'as replayed');
        const files = {
            ...sound(),
            ...record,
            'app/desktop/specs/pages/engine.json': `[\n    {"call": "configuration.show", "told": ${replayed}}\n]\n`,
            'specs/port/notes.md': `| \`${recordedAnswer}\` | the oracle's answer |\n| ${replayed} |\n`,
        };

        // Then - the rule of the old program says nothing of them
        expect(said(rules, files, { ...none, rule: 'I-34' })).toStrictEqual([]);
    });

    test("the kernel and the API that say the same blocks, and the command line's own terminal blocks", () => {
        // Given - the sound tree with a kernel and an API that list one another's blocks, and the terminal's view
        const files = { ...sound(), ...blockedKept };

        // Then - the rule of the blocks of a page says nothing of them
        expect(said(rules, files, { ...none, rule: 'P-03' })).toStrictEqual([]);
    });

    test("a code of a noun the kernel's owner list gives its folder, and the codes a call's refuses names", () => {
        // Given - the sound tree with a keychain code in the folder the owner list names, and two calls that refuse it
        const files = { ...sound(), ...ownersKept };

        // Then - neither the rule of a failure's owner nor the rule of one code says anything of them
        expect(said(rules, files, { ...none, rule: 'E-01' })).toStrictEqual([]);
        expect(said(rules, files, { ...none, rule: 'E-02' })).toStrictEqual([]);
    });

    test("the kernel and the API that say one tree, each in its own words, and the API's record of the spaces", () => {
        // Given - the sound tree with a kernel and an API that say an entry, a group and the navigation alike
        const files = { ...sound(), ...treedKept };

        // Then - the rule of the tree's one shape says nothing of them
        expect(said(rules, files, { ...none, rule: 'P-04' })).toStrictEqual([]);
    });

    test('the kernel and the API that say the same icons, and an extension and an outline that each place a page', () => {
        // Given - the sound tree with one list of icons and two pages of the machine space at two places
        const files = { ...sound(), ...iconedKept };

        // Then - the rule of a page's icon and place says nothing of them
        expect(said(rules, files, { ...none, rule: 'P-06' })).toStrictEqual([]);
    });

    test('a coded page with its body, and the contract generated beside it', () => {
        // Given - the sound tree with a page of accounts drawn by the code of display/signins.ts
        const files = { ...sound(), ...pagedKept };

        // Then - the rule of a page's one author says nothing of it
        expect(said(rules, files, { ...none, rule: 'P-01' })).toStrictEqual([]);
    });

    test('a part of the product drafted under the drafts', () => {
        // Given - the sound tree with a part whose home left the zones for __drafts__/
        const files = { ...sound(), ...describedKept };

        // Then - the rule of a unit's README and declaration says nothing of it
        expect(said(rules, files, { ...none, rule: 'D-01' })).toStrictEqual([]);
    });
});
