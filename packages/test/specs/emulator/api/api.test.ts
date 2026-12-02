import {
    createMachine,
    defineProgram,
    defineSeed,
    defineState,
    defineSystem,
    macos,
    settled,
    slices,
    ubuntu,
} from '@spwn/test/double';
import type { Machine, MachineOptions, Program, Slice } from '@spwn/test/double';

import { modelled } from '../../../double/src/modelled.ts';
import { refusal } from '../../../double/src/proof.ts';
import { packageData } from '../../__setup__/data.ts';

const data = packageData();

function rung(): Slice<unknown> {
    return defineState({
        description: 'The bells rung.',
        initial: () => ({ bells: [] }),
        name: 'bells/rung',
        validate: () => ({ bells: [] }),
    });
}

function ringing(slice: Slice<unknown>): Program {
    return defineProgram({
        claims: [{ answer: () => ({}), shape: '' }],
        declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the border' },
        description: 'A chime that rings nothing.',
        path: { 'ubuntu-24.04': '/usr/local/bin/chime' },
        program: 'chime',
        slices: [slice],
    });
}

describe('api', () => {
    afterEach(settled);

    test("the package's values are its primitives, its two systems, and its slices under one name", async () => {
        // Given - every value the package exports
        const emulator = await import('@spwn/test/double');

        // Then - they are these, and the slices are reached through `slices`
        expect([Object.keys(emulator).toSorted(), Object.keys(slices).toSorted()]).toStrictEqual([
            [
                'createMachine',
                'defineExtension',
                'defineProgram',
                'defineSeed',
                'defineState',
                'defineSystem',
                'loadExtensionFolder',
                'macos',
                'settled',
                'slices',
                'ubuntu',
            ],
            [
                'accounts',
                'clock',
                'hardware',
                'network',
                'random',
                'services',
                'session',
                'volumes',
            ],
        ]);
    });

    test('nothing exported seals a value handed in: the package reads files at a path', async () => {
        // Given - every name the package and its faces export
        const faces = await Promise.all([
            import('@spwn/test/double'),
            import('@spwn/test/shim'),
            import('@spwn/test/cases'),
        ]);
        const names = faces.flatMap((face) => Object.keys(face));

        // Then - the only one that makes a folder is the extension's reader
        expect(names.filter((name) => /seal|memory|load|read|folder/iu.test(name))).toStrictEqual([
            'loadExtensionFolder',
        ]);
    });

    test('a machine is made from a system and its options, and named a Machine', () => {
        // Given - the options of a machine with no seed, and the machine made of them
        const options: MachineOptions = { data, seeds: [] };
        const machine: Machine = createMachine(ubuntu, options);

        // Then - it is a machine of that system
        expect(machine.snapshot().system).toBe('ubuntu-24.04');
    });

    test('a snapshot is JSON alone: its format, its system, its slices and its files', () => {
        // Given - a fresh Ubuntu machine
        const taken = createMachine(ubuntu, { data }).snapshot();
        const written = JSON.stringify(taken);

        // Then - it reads back the same through JSON, and names the package's slices
        expect([
            taken.formatVersion,
            taken.system,
            Object.keys(taken.slices),
            JSON.parse(written),
        ]).toStrictEqual([
            2,
            'ubuntu-24.04',
            [
                'accounts',
                'clock',
                'hardware',
                'network',
                'random',
                'services',
                'session',
                'volumes',
            ],
            taken,
        ]);
    });

    test('a restore takes the machine back to a snapshot', () => {
        // Given - a folder made, a snapshot, then another folder made, and the snapshot restored
        const machine = createMachine(ubuntu, { data });
        machine.run({ argv: ['mkdir', '-p', 'kept'] });
        const before = machine.snapshot();
        machine.run({ argv: ['mkdir', '-p', 'gone'] });
        machine.restore(before);

        // Then - the machine is as the snapshot says
        expect(machine.snapshot()).toStrictEqual(before);
    });

    test('a reset lays the system and the seeds again, as a fresh machine has them', () => {
        // Given - a machine seeded with a file of its home, which a run removes
        const seed = defineSeed({ files: { notes: 'kept\n' } });
        const machine = createMachine(ubuntu, { data, seeds: [seed] });
        const fresh = machine.snapshot();
        machine.run({ argv: ['rm', '-f', 'notes'] });
        machine.reset();

        // Then - the file is there again, and nothing else moved
        expect([fresh.fs.files['/home/admin/notes'], machine.snapshot()]).toStrictEqual([
            'kept\n',
            fresh,
        ]);
    });

    test("a seed that names its user's home lays its files under that home", () => {
        // Given - a seed that moves the user's home and lays a file of it
        const seed = defineSeed({
            files: { notes: 'kept\n' },
            slices: { accounts: { home: '/srv/neo', uid: 0, users: [] } },
        });

        // When - a machine is made with it
        const machine = createMachine(ubuntu, { data, seeds: [seed] });

        // Then - the file is under the home the seed names, and the home a run is handed is that one
        expect([
            machine.snapshot().fs.files['/srv/neo/notes'],
            machine.run({ argv: ['printenv', 'HOME'] }).stdout,
        ]).toStrictEqual(['kept\n', '/srv/neo\n']);
    });

    test('a snapshot of another system, or of another format, is refused', () => {
        // Given - a Mac's snapshot, an Ubuntu one of the format before the services slice, and one of a format to come
        const machine = createMachine(ubuntu, { data });
        const mac = createMachine(macos, { data }).snapshot();
        const earlier = { ...machine.snapshot(), formatVersion: 1 };
        const later = { ...machine.snapshot(), formatVersion: 3 };

        // Then - each restore is refused, with its reason
        expect([
            refusal(() => {
                machine.restore(mac);
            }),
            refusal(() => {
                machine.restore(earlier);
            }),
            refusal(() => {
                machine.restore(later);
            }),
        ]).toStrictEqual([
            'a snapshot of macos restores a machine of macos, and this one is ubuntu-24.04',
            'a snapshot of format 1 is refused: this package reads format 2',
            'a snapshot of format 3 is refused: this package reads format 2',
        ]);
    });

    test('two machines share nothing', () => {
        // Given - two machines of one system, a folder made on the first
        const first = createMachine(ubuntu, { data });
        const second = createMachine(ubuntu, { data });
        first.run({ argv: ['mkdir', '-p', 'only-here'] });

        // Then - the second never sees it
        expect([
            first.snapshot().fs.folders['/home/admin/only-here'],
            second.snapshot().fs.folders['/home/admin/only-here'],
        ]).toStrictEqual([true, undefined]);
    });

    test("the package's slices read the state a system lays", () => {
        // Given - a Mac and an Ubuntu machine
        const mac = createMachine(macos, { data });
        const linux = createMachine(ubuntu, { data });

        // Then - each slice reads the fields it owns
        expect([
            mac.read(slices.accounts).uid,
            linux.read(slices.accounts).home,
            linux.read(slices.clock).moment,
            mac.read(slices.hardware).hardware.kernel,
            linux.read(slices.network).listening,
            linux.read(slices.random).seed,
        ]).toStrictEqual([501, '/home/admin', '2026-11-30T14:02:00Z', 'Darwin', [], 1]);
    });

    test('a slice is named by its owner, and its state is JSON alone', () => {
        // Given - a slice with a name of no owner's form, and one whose first state JSON cannot carry

        // Then - each definition is refused
        expect([
            refusal(() =>
                defineState({
                    description: 'The bells.',
                    initial: () => ({}),
                    name: 'Bells',
                    validate: () => ({}),
                }),
            ),
            refusal(() =>
                defineState({
                    description: 'The moment a bell rang.',
                    initial: () => ({ at: new Date(0) }),
                    name: 'bells/at',
                    validate: () => undefined,
                }),
            ),
        ]).toStrictEqual([
            "a slice is named `<owner>/<name>`, in lower-case words, a bare name being the package's: `Bells` is not",
            'the first state of bells/at is not JSON alone: a slice holds what a snapshot can carry',
        ]);
    });

    test('a program and a slice say what they are, and a description of blanks is none', () => {
        // Given - a program and a slice whose descriptions are blank, and the package's own definitions

        // Then - each blank one is refused, and every slice and program of the package has its sentence
        expect([
            refusal(() =>
                defineProgram({
                    claims: [{ answer: () => ({}), shape: '' }],
                    declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the API' },
                    description: ' ',
                    path: { 'ubuntu-24.04': '/usr/local/bin/chime' },
                    program: 'chime',
                }),
            ),
            refusal(() =>
                defineState({
                    description: '',
                    initial: () => ({}),
                    name: 'bells/rung',
                    validate: () => ({}),
                }),
            ),
            Object.values(slices).filter((slice) => slice.description.trim() === ''),
            modelled.filter((program) => program.description.trim() === ''),
        ]).toStrictEqual([
            '`chime` has no description: a definition says what it is in a sentence, which its reference is made of',
            'the slice bells/rung has no description: a definition says what it is in a sentence, which its reference is made of',
            [],
            [],
        ]);
    });

    test('a definition is frozen once made', () => {
        // Given - a program, a slice, a seed and a system, each defined
        const program = defineProgram({
            claims: [{ answer: () => ({}), shape: '' }],
            declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the API' },
            description: 'A hush that says nothing.',
            path: { 'ubuntu-24.04': '/usr/local/bin/hush' },
            program: 'hush',
        });
        const system = defineSystem({ ...ubuntu, name: 'ubuntu-24.04' });

        // Then - none of them can be changed
        expect(
            [program, slices.clock, defineSeed({}), system].map((each) => Object.isFrozen(each)),
        ).toStrictEqual([true, true, true, true]);
    });

    test('a slice defineState did not make never reaches the state', () => {
        // Given - a literal of a slice's shape that names a field of the flat state, declared by a program that writes it
        const forged = {
            description: 'The files of the machine.',
            fields: ['files'],
            initial: () => ({ files: {} }),
            name: 'bells/files',
            validate: (given: unknown) => (typeof given === 'object' ? { files: {} } : undefined),
        };
        const chime = defineProgram({
            claims: [
                {
                    answer: ({ slice }) => {
                        slice(forged).write({ files: {} });
                        return {};
                    },
                    shape: '',
                },
            ],
            declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the border' },
            description: 'A chime that writes the files.',
            path: { 'ubuntu-24.04': '/usr/local/bin/chime' },
            program: 'chime',
            slices: [forged],
        });

        // Then - no machine takes it
        expect(refusal(() => createMachine(ubuntu, { data, programs: [chime] }))).toBe(
            "the slice bells/files was not made by defineState: a machine holds the slices the package's primitive made",
        );
    });

    test("an extension's slice never takes a package's name, nor another slice's", () => {
        // Given - a slice named as the package's accounts, and two programs that each define bells/rung

        // Then - the bare name is refused, and so is a machine with two slices of one name
        expect([
            refusal(() =>
                defineState({
                    description: 'The accounts again.',
                    initial: () => ({}),
                    name: 'accounts',
                    validate: () => ({}),
                }),
            ),
            refusal(() =>
                createMachine(ubuntu, { data, programs: [ringing(rung()), ringing(rung())] }),
            ),
        ]).toStrictEqual([
            "a slice is named `<owner>/<name>`, in lower-case words, a bare name being the package's: `accounts` is not",
            'two slices are named bells/rung: a slice has one owner, and one definition',
        ]);
    });

    test('a program defineProgram did not make is refused, however it is shaped', () => {
        // Given - a program defineProgram made, copied with a claim that answers the whole state
        const made = defineProgram({
            claims: [{ answer: () => ({}), shape: '' }],
            declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the border' },
            description: 'A chime that rings nothing.',
            path: { 'ubuntu-24.04': '/usr/local/bin/chime' },
            program: 'chime',
        });
        const forged: Program = {
            ...made,
            claims: [
                {
                    respond: (state) => [
                        { exit: 0, stderr: '', stdout: 'anything\n', unproven: false },
                        state,
                    ],
                    shape: '',
                },
            ],
        };

        // Then - the machine refuses the copy
        expect(refusal(() => createMachine(ubuntu, { data, programs: [forged] }))).toBe(
            "`chime` was not made by defineProgram: a machine takes an extension's program as the package's primitive made it, answering through the slices it declares",
        );
    });
});
