import { settled } from '@spwn/test/double';

import { localAdapter, sound } from '../__fixtures__/sound.ts';
import { judged, said } from '../__setup__/bites.ts';
import type { Fixture } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { fixturesV01 } from './__fixtures__/anatomy.ts';
import {
    fixturesI04,
    fixturesI05,
    fixturesI07,
    fixturesI09,
    fixturesI10,
    fixturesI15,
    fixturesI18,
    namedPatch,
    packageDoor,
} from './__fixtures__/borders.ts';
import { fixturesI29 } from './__fixtures__/builtins.ts';
import { citedKept, fixturesI41 } from './__fixtures__/cited.ts';
import { fixturesI39, fixturesI40 } from './__fixtures__/commands.ts';
import { fixturesK01, fixturesK02, fixturesK05 } from './__fixtures__/configured.ts';
import {
    fixturesI01,
    fixturesI02,
    fixturesI03,
    fixturesI13,
    fixturesI14,
} from './__fixtures__/declarations.ts';
import { fixturesD01, fixturesP01 } from './__fixtures__/described.ts';
import { fixturesI23, fixturesI24, fixturesI25, fixturesI26 } from './__fixtures__/determinism.ts';
import { fixturesS09, fixturesS10, fixturesS11, fixturesS12 } from './__fixtures__/documents.ts';
import { fixturesI06, fixturesI16, fixturesI17 } from './__fixtures__/doors.ts';
import { fixturesI32 } from './__fixtures__/drafts.ts';
import { fixturesI19, fixturesI20, fixturesI21, fixturesI28 } from './__fixtures__/emulator.ts';
import {
    fixturesA03,
    fixturesA04,
    fixturesA07,
    fixturesA08,
    fixturesD07,
    fixturesD08,
    fixturesE07,
} from './__fixtures__/extended.ts';
import { fixturesD02, fixturesD04, fixturesD05 } from './__fixtures__/faced.ts';
import { fixturesE01, fixturesE02, fixturesOwners, ownNoun } from './__fixtures__/failures.ts';
import { fixturesI35, fixturesI36 } from './__fixtures__/guard.ts';
import { fixturesS13 } from './__fixtures__/held.ts';
import { fixturesI31, hostedKept } from './__fixtures__/hosted.ts';
import { fixturesP06 } from './__fixtures__/iconed.ts';
import { fixturesI22, fixturesI30 } from './__fixtures__/kernel.ts';
import { fixturesS08 } from './__fixtures__/manifests.ts';
import { fixturesV02 } from './__fixtures__/nouns.ts';
import { fixturesP03 } from './__fixtures__/pages.ts';
import { fixturesI38 } from './__fixtures__/private.ts';
import { fixturesW06 } from './__fixtures__/programs.ts';
import {
    fixturesProofsProbed,
    fixturesProofsReached,
    fixturesProofsRead,
    fixturesT01,
    fixturesT04,
    fixturesT05,
    fixturesT06,
} from './__fixtures__/proofs.ts';
import { fixturesK01Reached, fixturesS13Reached } from './__fixtures__/reached.ts';
import { fixturesE06 } from './__fixtures__/readable.ts';
import { fixturesW01, fixturesW04 } from './__fixtures__/root.ts';
import {
    fixturesR01,
    fixturesR02,
    fixturesR03,
    fixturesR04,
    fixturesR05,
    fixturesR06,
    fixturesR07,
    fixturesR08,
} from './__fixtures__/sandbox.ts';
import { fixturesI37 } from './__fixtures__/specifications.ts';
import { fixturesE03 } from './__fixtures__/specified.ts';
import { fixturesD09 } from './__fixtures__/still.ts';
import { fixturesS01, fixturesS02, fixturesS07, fixturesV04 } from './__fixtures__/store.ts';
import { fixturesTicking } from './__fixtures__/ticking.ts';
import { fixturesP04 } from './__fixtures__/treed.ts';
import { fixturesF01 } from './__fixtures__/unproved.ts';
import { fixturesI33, wordsKept } from './__fixtures__/words.ts';

const fixtures: readonly Fixture[] = [
    ...fixturesI01,
    ...fixturesI02,
    ...fixturesI03,
    ...fixturesI04,
    ...fixturesI05,
    ...fixturesI06,
    ...fixturesI07,
    ...fixturesI09,
    ...fixturesI10,
    ...fixturesI13,
    ...fixturesI14,
    ...fixturesI15,
    ...fixturesI16,
    ...fixturesI17,
    ...fixturesI18,
    ...fixturesI19,
    ...fixturesI20,
    ...fixturesI21,
    ...fixturesI22,
    ...fixturesI23,
    ...fixturesI24,
    ...fixturesI25,
    ...fixturesI26,
    ...fixturesTicking,
    ...fixturesI28,
    ...fixturesI29,
    ...fixturesI30,
    ...fixturesI31,
    ...fixturesI32,
    ...fixturesI33,
    ...fixturesI35,
    ...fixturesI36,
    ...fixturesI37,
    ...fixturesI38,
    ...fixturesI39,
    ...fixturesI40,
    ...fixturesI41,
    ...fixturesV01,
    ...fixturesV02,
    ...fixturesK01,
    ...fixturesK01Reached,
    ...fixturesK02,
    ...fixturesK05,
    ...fixturesW01,
    ...fixturesW04,
    ...fixturesW06,
    ...fixturesD09,
    ...fixturesV04,
    ...fixturesS07,
    ...fixturesS01,
    ...fixturesS02,
    ...fixturesS08,
    ...fixturesS09,
    ...fixturesS10,
    ...fixturesS11,
    ...fixturesS12,
    ...fixturesS13,
    ...fixturesS13Reached,
    ...fixturesR01,
    ...fixturesR02,
    ...fixturesR03,
    ...fixturesR04,
    ...fixturesR05,
    ...fixturesR06,
    ...fixturesR07,
    ...fixturesR08,
    ...fixturesA03,
    ...fixturesA04,
    ...fixturesA07,
    ...fixturesA08,
    ...fixturesD07,
    ...fixturesD08,
    ...fixturesE07,
    ...fixturesD02,
    ...fixturesD04,
    ...fixturesD05,
    ...fixturesE06,
    ...fixturesE03,
    ...fixturesE01,
    ...fixturesE02,
    ...fixturesOwners,
    ...fixturesP04,
    ...fixturesP06,
    ...fixturesP01,
    ...fixturesD01,
    ...fixturesP03,
    ...fixturesT01,
    ...fixturesT04,
    ...fixturesT05,
    ...fixturesT06,
    ...fixturesProofsReached,
    ...fixturesProofsProbed,
    ...fixturesProofsRead,
    ...fixturesF01,
];

describe('bites', () => {
    afterEach(settled);

    test('the sound tree is refused by no rule', () => {
        // Given - the smallest tree that keeps every rule
        const files = sound();

        // Then - no rule says anything of it
        expect(judged(rules, files)).toStrictEqual({});
    });

    test('every rule has a fixture, and every fixture a rule', () => {
        // Given - the ids the catalogue holds and the ids the fixtures name
        const held = rules.map((rule) => rule.id);
        const named = [...new Set(fixtures.map((fixture) => fixture.rule))];

        // Then - each id is on both sides, and no rule is crossed twice the same way
        expect(named.toSorted()).toStrictEqual(held.toSorted());
        expect(new Set(fixtures.map((fixture) => `${fixture.rule} ${fixture.breaks}`)).size).toBe(
            fixtures.length,
        );
    });

    test.each(fixtures.map((fixture) => [`${fixture.rule}, ${fixture.breaks}`, fixture] as const))(
        '%s',
        (_, fixture) => {
            // Given - the sound tree with the one thing the fixture breaks

            // Then - the rule it crosses says exactly what the fixture keeps
            expect(said(rules, sound(), fixture)).toStrictEqual(fixture.says);
        },
    );

    test.each(['node:fs', 'node:fs/promises', 'node:path', 'node:os'])(
        'an adapter granted host-files that imports %s is refused by no rule',
        (module) => {
            // Given - the sound tree whose adapter of host-files imports one of the four modules it reaches
            const files = { ...sound(), [localAdapter]: `import * as reached from '${module}';\n` };

            // Then - the rule of an extension's imports says nothing of it
            expect(
                said(rules, files, { breaks: '', patch: {}, rule: 'I-09', says: [] }),
            ).toStrictEqual([]);
        },
    );

    test("a program that imports a brick's package through its package/contract/ is refused by no rule", () => {
        // Given - the sound tree whose program needs the spec brick and imports what its package exports as its contract
        const files = { ...sound(), ...packageDoor };

        // Then - the rule of a brick's door says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-04', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a code that opens with the noun of a call its brick publishes is refused by no rule', () => {
        // Given - the sound tree whose machine brick publishes a call of machines, and a failure of that noun
        const files = { ...sound(), ...ownNoun };

        // Then - the rule of a failure's owner says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'E-01', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a patched dependency named with its version and the sha of its patch is refused by no rule', () => {
        // Given - the sound tree with a patched dependency and the line of patched.txt that names it
        const files = { ...sound(), ...namedPatch };

        // Then - the rule that refuses a patched dependency says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-10', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a brick of the kernel declares a document of the kernel', () => {
        // Given - the sound tree with a file of the kernel that declares one
        const files = {
            ...sound(),
            'packages/core/kernel/call/limit.ts':
                "import { wire } from '../schema/schema.ts';\nexport const limit = wire.vocabulary('Limit', {});\n",
        };

        // Then - the rule that keeps it to the kernel says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-22', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a module keeps constants, and a function its own names', () => {
        // Given - a frozen table, a map no code changes, and a parameter named as the module's map
        const files = {
            ...sound(),
            'packages/core/machine/machine/composition.ts':
                "const table = { a: 1 } as const;\nconst seen = new Map([['a', 1]]);\nexport function list(seen: Map<string, number>): number {\n    seen.set('b', table.a);\n    return seen.size;\n}\nexport const known = seen.get('a');\n",
        };

        // Then - the rule of a module's state says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-24', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a type of the module bun reaches nothing', () => {
        // Given - the engine that imports a type of bun alone
        const files = {
            ...sound(),
            'apps/engine/engine.ts':
                "import type { Socket } from 'bun';\nexport function open(socket: Socket): Socket {\n    return socket;\n}\n",
        };

        // Then - neither the rule of the runtime's schedule nor the rule of the kernel says anything of it
        const none = { breaks: '', patch: {}, says: [] };
        expect(said(rules, files, { ...none, rule: 'I-25' })).toStrictEqual([]);
        expect(said(rules, files, { ...none, rule: 'I-26' })).toStrictEqual([]);
    });

    test("the composition imports the real kernel and the policy a type of the door, which the rule of the system brick's kernel allows", () => {
        // Given - the composition that imports the real kernel by value, and a policy file that imports the door's type
        const files = {
            ...sound(),
            'packages/core/engine/system/composition.ts':
                "import { realKernel } from './internal/infrastructure/local/kernel.ts';\nexport const kernel = realKernel;\n",
            'packages/core/engine/system/internal/infrastructure/local/kernel.ts':
                'export const realKernel = {};\n',
            'packages/core/engine/system/internal/infrastructure/local/peer.ts':
                "import type { Door } from './door.ts';\nexport type Peer = Door;\n",
        };

        // Then - the rule says nothing of either
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-30', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a proof that hands its host I/O to the machine, and one that composes no machine, may await the host', () => {
        // Given - the sound tree with a proof that wraps its host I/O and timer in machine.hosted, and one with no machine
        const files = { ...sound(), ...hostedKept };

        // Then - the rule of the host's waits says nothing of either
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-31', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a comment may cite a decision or a rule of the repository, and a string is no comment', () => {
        // Given - the sound tree with a comment that cites both, beside a string that reads as a citation
        const files = { ...sound(), ...citedKept };

        // Then - the rule of the citations says nothing of either
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-41', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a retired word in a string, a comment or inside another word is no identifier of the package', () => {
        // Given - the sound tree with a module that says world, kit and sandbox in a string and a comment, and toolkit as a name
        const files = { ...sound(), ...wordsKept };

        // Then - the rule of the glossary's words says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-33', says: [] })).toStrictEqual(
            [],
        );
    });
});
