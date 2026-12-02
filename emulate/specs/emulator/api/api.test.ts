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
} from '@spwn/emulate';
import type {
    Accounts,
    Clock,
    Machine,
    MachineOptions,
    Program,
    Slice,
} from '@spwn/emulate';

import { modelled } from '../../../src/modelled.ts';
import { refusal } from '../../../src/proof.ts';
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
        const emulator = await import('@spwn/emulate');

        // Then - they are these, and the slices are reached through `slices`
        expect([Object.keys(emulator).toSorted(), Object.keys(slices).toSorted()]).toStrictEqual([
            [
                'createMachine',
                'defineExtension',
                'defineProgram',
                'defineSeed',
                'defineState',
                'defineSystem',
                'macos',
                'settled',
                'slices',
                'ubuntu',
            ],
            ['accounts', 'clock', 'hardware', 'network', 'random', 'services'],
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
            1,
            'ubuntu-24.04',
            ['accounts', 'clock', 'hardware', 'network', 'random', 'services'],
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

    test('a snapshot of another system, or of another format, is refused', () => {
        // Given - a Mac's snapshot, and an Ubuntu one of a format to come
        const machine = createMachine(ubuntu, { data });
        const mac = createMachine(macos, { data }).snapshot();
        const later = { ...machine.snapshot(), formatVersion: 2 };

        // Then - both restores are refused, each with its reason
        expect([
            refusal(() => {
                machine.restore(mac);
            }),
            refusal(() => {
                machine.restore(later);
            }),
        ]).toStrictEqual([
            'a snapshot of macos restores a machine of macos, and this one is ubuntu-24.04',
            'a snapshot of format 2 is refused: this package reads format 1',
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

    test('a run is its argv, its input and its caller, root running it behind sudo -n', () => {
        // Given - a machine, `true` run as its user, and run as root, which no case has run behind sudo
        const machine = createMachine(ubuntu, { data });
        const user = machine.run({ argv: ['true'], caller: 'user', stdin: '' }).exit;

        // Then - the user's run is answered, and the root run is refused as the run behind sudo it is
        expect([user, refusal(() => machine.run({ argv: ['true'], caller: 'root' }))]).toStrictEqual([
            0,
            'nobody has proven what `sudo -n true` answers on ubuntu-24.04: add a case',
        ]);
    });

    test('a process is served by its program, its name and its variables', () => {
        // Given - a listener curl's cases start, served on a machine
        const machine = createMachine(ubuntu, { data });
        machine.serve({
            env: { ADDRESS: '127.0.0.1', PORT: '8080', STATUS: '200' },
            process: 'listening',
            program: 'curl',
        });

        // Then - the network slice holds it
        expect(machine.read(slices.network).listening).toStrictEqual([
            { address: '127.0.0.1', http: 200, port: 8080 },
        ]);
    });

    test('a seed lays a file as text, or with its mode and its owner at its clean path', () => {
        // Given - a seed of one file as text and one with its mode and owner, named with a slash too many
        const machine = createMachine(ubuntu, {
            data,
            seeds: [
                defineSeed({
                    files: {
                        'keys//held': { content: 'secret\n', mode: 0o600, owner: 'root' },
                        notes: 'kept\n',
                    },
                }),
            ],
        });
        const { fs } = machine.snapshot();

        // Then - both are laid, the second with its mode and its owner
        expect([
            fs.files['/home/admin/notes'],
            fs.files['/home/admin/keys/held'],
            fs.modes['/home/admin/keys/held'],
            fs.owners['/home/admin/keys/held'],
        ]).toStrictEqual(['kept\n', 'secret\n', 0o600, 'root']);
    });

    test("the package's slices are typed by their names, and date and systemctl answer through them", () => {
        // Given - the clock and the accounts of a fresh machine, read as the types the package names
        const machine = createMachine(ubuntu, { data });
        const clock: Clock = machine.read(slices.clock);
        const accounts: Accounts = machine.read(slices.accounts);
        const named = (program: string): string[] =>
            modelled
                .find((found) => found.program === program)
                ?.slices.map((slice) => slice.name) ?? [];

        // Then - they read as the system lays them, and date and systemctl declare the slices they answer through
        expect([clock.moment, accounts.home, named('date'), named('systemctl')]).toStrictEqual([
            '2026-11-30T14:02:00Z',
            '/home/admin',
            ['clock'],
            ['services'],
        ]);
    });

    test('the PATH face is curated: a world of a system, the guest it opens in, and what it leaves', async () => {
        // Given - every value the PATH face exports
        const face = await import('@spwn/emulate/shim');

        // Then - they are these
        expect(Object.keys(face).toSorted()).toStrictEqual([
            'guest',
            'guestMarker',
            'pinned',
            'unclosed',
            'world',
        ]);
    });
});
