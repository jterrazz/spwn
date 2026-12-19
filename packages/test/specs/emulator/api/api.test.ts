import {
    composeMachine,
    defineProgram,
    defineSeed,
    defineState,
    defineSystem,
    macos,
    settled,
    states,
    ubuntu,
} from '@spwn/test/double';
import type { Machine, MachineOptions, Program, State } from '@spwn/test/double';

import { packageData } from '../../../case/own.ts';
import { doubled } from '../../../double/src/doubled.ts';
import { refusal } from '../../../double/src/proof.ts';

const data = packageData();

function rung(): State<unknown> {
    return defineState({
        description: 'The bells rung.',
        initial: () => ({ bells: [] }),
        name: 'bells/rung',
        validate: () => ({ bells: [] }),
    });
}

function ringing(state: State<unknown>): Program {
    return defineProgram({
        scenarios: [{ answer: () => ({}), shape: '' }],
        declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the border' },
        description: 'A chime that rings nothing.',
        path: { 'ubuntu-24.04': '/usr/local/bin/chime' },
        program: 'chime',
        states: [state],
    });
}

describe('api', () => {
    afterEach(settled);

    test("the package's values are its primitives, its two systems, and its states under one name", async () => {
        // Given - every value the package exports
        const emulator = await import('@spwn/test/double');

        // Then - they are these, and the states are reached through `states`
        expect([Object.keys(emulator).toSorted(), Object.keys(states).toSorted()]).toStrictEqual([
            [
                'composeMachine',
                'defineExtension',
                'defineProgram',
                'defineSeed',
                'defineState',
                'defineSystem',
                'grounds',
                'macos',
                'messageOf',
                'readExtensionFolder',
                'settled',
                'states',
                'systems',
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
            import('@spwn/test/bin'),
            import('@spwn/test/cases'),
        ]);
        const names = faces.flatMap((face) => Object.keys(face));

        // Then - the only one that makes a folder is the extension's reader
        expect(names.filter((name) => /seal|memory|load|read|folder/iu.test(name))).toStrictEqual([
            'readExtensionFolder',
        ]);
    });

    test('a machine is made from a system and its options, and named a Machine', () => {
        // Given - the options of a machine with no seed, and the machine made of them
        const options: MachineOptions = { data, seeds: [] };
        const machine: Machine = composeMachine(ubuntu, options);

        // Then - it is a machine of that system
        expect(machine.snapshot().system).toBe('ubuntu-24.04');
    });

    test('a snapshot is JSON alone: its format, its system, its states and its files', () => {
        // Given - a fresh Ubuntu machine
        const taken = composeMachine(ubuntu, { data }).snapshot();
        const written = JSON.stringify(taken);

        // Then - it reads back the same through JSON, and names the package's states
        expect([
            taken.formatVersion,
            taken.system,
            Object.keys(taken.states),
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
        const machine = composeMachine(ubuntu, { data });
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
        const machine = composeMachine(ubuntu, { data, seeds: [seed] });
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
            states: { accounts: { home: '/srv/neo', uid: 0, users: [] } },
        });

        // When - a machine is made with it
        const machine = composeMachine(ubuntu, { data, seeds: [seed] });

        // Then - the file is under the home the seed names, and the home a run is handed is that one
        expect([
            machine.snapshot().fs.files['/srv/neo/notes'],
            machine.run({ argv: ['printenv', 'HOME'] }).stdout,
        ]).toStrictEqual(['kept\n', '/srv/neo\n']);
    });

    test('a snapshot of another system, or of another format, is refused', () => {
        // Given - a Mac's snapshot, an Ubuntu one of the format before the services state, and one of a format to come
        const machine = composeMachine(ubuntu, { data });
        const mac = composeMachine(macos, { data }).snapshot();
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
        const first = composeMachine(ubuntu, { data });
        const second = composeMachine(ubuntu, { data });
        first.run({ argv: ['mkdir', '-p', 'only-here'] });

        // Then - the second never sees it
        expect([
            first.snapshot().fs.folders['/home/admin/only-here'],
            second.snapshot().fs.folders['/home/admin/only-here'],
        ]).toStrictEqual([true, undefined]);
    });

    test("the package's states read the state a system lays", () => {
        // Given - a Mac and an Ubuntu machine
        const mac = composeMachine(macos, { data });
        const linux = composeMachine(ubuntu, { data });

        // Then - each state reads the fields it owns
        expect([
            mac.read(states.accounts).uid,
            linux.read(states.accounts).home,
            linux.read(states.clock).moment,
            mac.read(states.hardware).hardware.kernel,
            linux.read(states.network).listening,
            linux.read(states.random).seed,
        ]).toStrictEqual([501, '/home/admin', '2026-11-30T14:02:00Z', 'Darwin', [], 1]);
    });

    test('a state is named by its owner, and its state is JSON alone', () => {
        // Given - a state with a name of no owner's form, and one whose first state JSON cannot carry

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
            "a state is named `<owner>/<name>`, in lower-case words, a bare name being the package's: `Bells` is not",
            'the first state of bells/at is not JSON alone: a state holds what a snapshot can carry',
        ]);
    });

    test('a program and a state say what they are, and a description of blanks is none', () => {
        // Given - a program and a state whose descriptions are blank, and the package's own definitions

        // Then - each blank one is refused, and every state and program of the package has its sentence
        expect([
            refusal(() =>
                defineProgram({
                    scenarios: [{ answer: () => ({}), shape: '' }],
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
            Object.values(states).filter((state) => state.description.trim() === ''),
            doubled.filter((program) => program.description.trim() === ''),
        ]).toStrictEqual([
            '`chime` has no description: a definition says what it is in a sentence, which its reference is made of',
            'the state bells/rung has no description: a definition says what it is in a sentence, which its reference is made of',
            [],
            [],
        ]);
    });

    test('a definition is frozen once made', () => {
        // Given - a program, a state, a seed and a system, each defined
        const program = defineProgram({
            scenarios: [{ answer: () => ({}), shape: '' }],
            declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the API' },
            description: 'A hush that says nothing.',
            path: { 'ubuntu-24.04': '/usr/local/bin/hush' },
            program: 'hush',
        });
        const system = defineSystem({ ...ubuntu, name: 'ubuntu-24.04' });

        // Then - none of them can be changed
        expect(
            [program, states.clock, defineSeed({}), system].map((each) => Object.isFrozen(each)),
        ).toStrictEqual([true, true, true, true]);
    });

    test('a state defineState did not make never reaches the state', () => {
        // Given - a literal of a state's shape that names a field of the flat state, declared by a program that writes it
        const forged = {
            description: 'The files of the machine.',
            fields: ['files'],
            initial: () => ({ files: {} }),
            name: 'bells/files',
            validate: (given: unknown) => (typeof given === 'object' ? { files: {} } : undefined),
        };
        const chime = defineProgram({
            scenarios: [
                {
                    answer: ({ state }) => {
                        state(forged).write({ files: {} });
                        return {};
                    },
                    shape: '',
                },
            ],
            declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the border' },
            description: 'A chime that writes the files.',
            path: { 'ubuntu-24.04': '/usr/local/bin/chime' },
            program: 'chime',
            states: [forged],
        });

        // Then - no machine takes it
        expect(refusal(() => composeMachine(ubuntu, { data, programs: [chime] }))).toBe(
            "the state bells/files was not made by defineState: a machine holds the states the package's primitive made",
        );
    });

    test("an extension's state never takes a package's name, nor another state's", () => {
        // Given - a state named as the package's accounts, and two programs that each define bells/rung

        // Then - the bare name is refused, and so is a machine with two states of one name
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
                composeMachine(ubuntu, { data, programs: [ringing(rung()), ringing(rung())] }),
            ),
        ]).toStrictEqual([
            "a state is named `<owner>/<name>`, in lower-case words, a bare name being the package's: `accounts` is not",
            'two states are named bells/rung: a state has one owner, and one definition',
        ]);
    });

    test('a program defineProgram did not make is refused, however it is shaped', () => {
        // Given - a program defineProgram made, copied with a scenario that answers the whole state
        const made = defineProgram({
            scenarios: [{ answer: () => ({}), shape: '' }],
            declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the border' },
            description: 'A chime that rings nothing.',
            path: { 'ubuntu-24.04': '/usr/local/bin/chime' },
            program: 'chime',
        });
        const forged: Program = {
            ...made,
            scenarios: [
                {
                    respond: (state) => [
                        { exit: 0, stderr: '', stdout: 'anything\n', refused: false },
                        state,
                    ],
                    shape: '',
                },
            ],
        };

        // Then - the machine refuses the copy
        expect(refusal(() => composeMachine(ubuntu, { data, programs: [forged] }))).toBe(
            "`chime` was not made by defineProgram: a machine takes an extension's program as the package's primitive made it, answering through the states it declares",
        );
    });
});
