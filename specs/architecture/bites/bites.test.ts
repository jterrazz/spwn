import {
    accountsMore,
    localAdapter,
    manifest,
    osZone,
    product,
    sound,
    zone,
} from '../__fixtures__/sound.ts';
import { anatomy } from '../__setup__/anatomy.ts';
import { judged, said } from '../__setup__/bites.ts';
import type { Fixture } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { stood } from '../__setup__/rules/oldprogram.ts';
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
} from './__fixtures__/borders.ts';
import { fixturesI29 } from './__fixtures__/builtins.ts';
import { fixturesK01, fixturesK02, fixturesK05 } from './__fixtures__/configured.ts';
import {
    fixturesI01,
    fixturesI02,
    fixturesI03,
    fixturesI13,
    fixturesI14,
} from './__fixtures__/declarations.ts';
import { fixturesI23, fixturesI24, fixturesI25, fixturesI26 } from './__fixtures__/determinism.ts';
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
import {
    fixturesD02,
    fixturesD04,
    fixturesD05,
    outlinedExtension,
    thinFace,
} from './__fixtures__/faced.ts';
import { fixturesI35, fixturesI36, rust } from './__fixtures__/guard.ts';
import { fixturesI31, hostedKept } from './__fixtures__/hosted.ts';
import { fixturesI22, fixturesI30 } from './__fixtures__/kernel.ts';
import { fixturesI34 } from './__fixtures__/oldprogram.ts';
import { fixturesI27 } from './__fixtures__/oracle.ts';
import { fixturesE06, readableKept } from './__fixtures__/readable.ts';
import { fixturesW01, fixturesW04 } from './__fixtures__/root.ts';
import {
    fixturesR01,
    fixturesR02,
    fixturesR03,
    fixturesR04,
    fixturesR05,
    fixturesR06,
    fixturesR07,
} from './__fixtures__/sandbox.ts';
import { fixturesI37 } from './__fixtures__/specifications.ts';
import { fixturesE03, specifiedKept } from './__fixtures__/specified.ts';
import {
    fixturesS01,
    fixturesS02,
    fixturesS07,
    fixturesS14,
    fixturesV04,
} from './__fixtures__/store.ts';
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
    ...fixturesI27,
    ...fixturesI28,
    ...fixturesI29,
    ...fixturesI30,
    ...fixturesI31,
    ...fixturesI32,
    ...fixturesI33,
    ...fixturesI34,
    ...fixturesI35,
    ...fixturesI36,
    ...fixturesI37,
    ...fixturesV01,
    ...fixturesK01,
    ...fixturesK02,
    ...fixturesK05,
    ...fixturesW01,
    ...fixturesW04,
    ...fixturesV04,
    ...fixturesS07,
    ...fixturesS01,
    ...fixturesS02,
    ...fixturesS14,
    ...fixturesR01,
    ...fixturesR02,
    ...fixturesR03,
    ...fixturesR04,
    ...fixturesR05,
    ...fixturesR06,
    ...fixturesR07,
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
    ...fixturesE03,
    ...fixturesE06,
];

describe('bites', () => {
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
            'core/kernel/call/limit.ts':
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
            'core/machine/machine/composition.ts':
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
            'app/engine/engine.ts':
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
            'core/engine/system/composition.ts':
                "import { realKernel } from './internal/infrastructure/local/kernel.ts';\nexport const kernel = realKernel;\n",
            'core/engine/system/internal/infrastructure/local/kernel.ts':
                'export const realKernel = {};\n',
            'core/engine/system/internal/infrastructure/local/peer.ts':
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

    test('a retired word in a string, a comment or inside another word is no identifier of the package', () => {
        // Given - the sound tree with a module that says world, kit and sandbox in a string and a comment, and toolkit as a name
        const files = { ...sound(), ...wordsKept };

        // Then - the rule of the glossary's words says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-33', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a file of Go under __legacy__ is the oracle or the old product, which no rule judges', () => {
        // Given - the sound tree with a file of Go in the oracle's module and one in a folder of the old product
        const files = {
            ...sound(),
            '__legacy__/go/primitives/board/helpers/x.go': 'package helpers\n',
            '__legacy__/machines/main.go': 'package main\n',
        };

        // Then - no rule says anything of either
        expect(judged(rules, files)).toStrictEqual({});
    });

    test('a space whose zone left is held when a part of it is drafted with its home in the drafts of the core', () => {
        // Given - the sound tree whose OS space is no zone, and whose product says its part Workflows is drafted under __drafts__/outline/core/os
        const files = {
            ...sound(),
            'core/os/zone.yaml': zone('core/os', osZone.replace('space: os\n', '')),
            '__drafts__/outline/core/os/zone.yaml': zone('core/os', osZone),
            'product.yaml': `${product}parts:\n    - {name: Workflows, space: os, state: drafted, home: [__drafts__/outline/core/os]}\n`,
        };

        // Then - the rule of the spaces says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-13', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a file of Go under __drafts__ is a draft, which no rule judges, and a draft that imports itself is read by none', () => {
        // Given - the sound tree with the Go of a dropped brick saved among the drafts, an outline's code importing its own file, and a Makefile whose comment names the drafts
        const files = {
            ...sound(),
            '__drafts__/go/core/agent/agent/agent.go': 'package agent\n',
            '__drafts__/outline/primitives/spec/package/src/index.ts':
                "export { check } from './internal/check.ts';\n",
            '__drafts__/outline/primitives/spec/package/src/internal/check.ts':
                'export const check = 0;\n',
            Makefile:
                '# value: the drafts, __drafts__/, are read by no target.\ncheck:\n\tbun test ./core\n',
        };

        // Then - no rule says anything of them
        expect(judged(rules, files)).toStrictEqual({});
    });

    test('the words of the old program spare the words that only end in them, and the folders of the root the repository leaves be', () => {
        // Given - the sound tree with a word that ends in the name, one that holds it after a letter, and the files of the oracle's folder, of the drafts and of a build, each at its own root path
        const files = {
            ...sound(),
            'docs/guides/words.md': 'An attestation and a workstation.\n',
            '__legacy__/go/old.md': `The ${stood} runs it.\n`,
            '__drafts__/old.md': `The ${stood} runs it.\n`,
            'app/desktop/dist/old.js': `The ${stood} runs it.\n`,
            'app/desktop/native/target/old.rs': `The ${stood} runs it.\n`,
        };

        // Then - the rule of the old program says nothing of them
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-34', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a crate of the door at its budget is refused by no rule, its tests, its proofs and its build left out', () => {
        // Given - the sound tree with 2460 lines of the door's Rust, and as many again in its tests, its proofs and its build
        const files = {
            ...sound(),
            'native/door/src/verbs.rs': rust(2459),
            'native/door/build.rs': rust(1),
            'native/door/src/verbs_test.rs': rust(2460),
            'native/door/tests/supervise.rs': rust(2460),
            'native/door/target/debug/build/out.rs': rust(2460),
        };

        // Then - the rule of the door's budget says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-36', says: [] })).toStrictEqual(
            [],
        );
    });

    test('the list of retired keys beside its description, importing the schema twice, and an extension that ships the kind it declares, are refused by no rule of the store', () => {
        // Given - the sound tree with the plugin API's list of retired keys and the sign-ins accounts declares and ships
        const files = {
            ...sound(),
            'core/plugin/retired.ts':
                "import { retired as said } from '../kernel/schema/schema.ts';\nimport type { Hint } from '../kernel/schema/schema.ts';\nexport const retired: readonly Hint[] = [said('manifest', 'remove the line')];\n",
            'extensions/accounts/extension.yaml': manifest(
                'accounts',
                accountsMore,
                'kinds:\n    - sign-in\n',
            ),
            'extensions/accounts/store/sign-in/gh.yaml': 'kind: sign-in\n',
            'extensions/accounts/store/sign-in/gh/README.md': '# gh\n',
        };

        // Then - neither the rule of the entries nor the rule of the retired keys says anything of it
        const none = { breaks: '', patch: {}, says: [] };
        expect(said(rules, files, { ...none, rule: 'S-01' })).toStrictEqual([]);
        expect(said(rules, files, { ...none, rule: 'S-14' })).toStrictEqual([]);
    });

    test('a proof of the root child may name the guard', () => {
        // Given - the sound tree with a test of the root child that names the guard's path
        const files = {
            ...sound(),
            'core/engine/system/specs/root/host/host.test.ts':
                "export const guard = '/opt/spwn/spwn-supervise';\n",
        };

        // Then - the rule of the guard's one name says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-35', says: [] })).toStrictEqual(
            [],
        );
    });

    test('an outline extension keeps the file of its API beside its manifest', () => {
        // Given - the sound tree with an outline extension that holds its README, its manifest and its extension.ts
        const files = { ...sound(), ...outlinedExtension };

        // Then - the rule of emptiness says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'D-02', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a face imports a display and asks the runtime by node:, and its composition imports the shell', () => {
        // Given - the sound tree whose window imports a display and node:path, and whose composition imports the shell
        const files = { ...sound(), ...thinFace };

        // Then - the rule of the faces says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'D-05', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a failure of a contract, its copy in the specimen, and findings whose sentence is written or relayed', () => {
        // Given - the sound tree with a failure, the specimen's copy of it, and four findings that say a text
        const files = { ...sound(), ...readableKept };

        // Then - the rule of the written sentences says nothing of them
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'E-06', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a failure a proof asserts by its code, and one a proof names by its .code', () => {
        // Given - the sound tree with a call that lists two failures, each ended in by a proof
        const files = { ...sound(), ...specifiedKept };

        // Then - the rule of the declared outcomes says nothing of them
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'E-03', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a file of Go in a brick is no longer left to the oracle by the anatomy', () => {
        // Given - the sound tree with a Go file where the anatomy knows no folder
        const files = { ...sound(), 'primitives/board/helpers/x.go': 'package helpers\n' };

        // Then - the anatomy of the TypeScript judges it as any other name
        expect(
            said(rules, files, { breaks: '', patch: {}, rule: anatomy.id, says: [] }),
        ).toStrictEqual(['primitives/board/helpers: not a name of the anatomy']);
    });
});
