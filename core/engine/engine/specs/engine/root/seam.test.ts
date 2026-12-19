import { defineCall } from '../../../../../extension/bind.ts';
import {
    homeFiles,
    machineSpace,
    runAsRoot,
    runOnMachine,
} from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { defineKey } from '../../../../../extension/key.ts';
import type { Key } from '../../../../../extension/key.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { admitting } from '../../../../device/contract/presented.ts';
import { createRoot, realKernel } from '../../../../system/composition.ts';
import type { Root, Start } from '../../../../system/contract/root.ts';
import { over, rooted } from '../../../composition.ts';
import { lifter, named, raise, refusedIn, refusedOf, rootCore } from './__setup__/lifter.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the words root is refused in to a far caller, after the machine, and as the command line ends with them.
const farSaid = "root is asked only on This Mac's own engine, never by a paired device";

// value: the context of a call a paired device asked through the link.
function far(): ReturnType<typeof background> {
    return admitting(background(), {
        channels: [],
        fingerprint: 'SHA256:phone',
        name: 'phone',
        paired: '',
    });
}

// value: the words a reach was refused in, none when it answered.
async function refusal(reach: () => Promise<unknown>): Promise<string> {
    try {
        await reach();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: the one root of a composition, whose hosts start no child of a plan but count each start they are asked.
function counted(starts: string[], hosts: string[]): Root {
    const root = createRoot(kernel);
    const start: Start = async () => {
        starts.push('started');
        return await Promise.reject(new Error('no child of a plan in this proof'));
    };
    return {
        guest: root.guest,
        host: (askpass) => {
            hosts.push(askpass);
            return root.hostOf(start, askpass);
        },
        hostOf: root.hostOf,
    };
}

// value: the engine composed over the lifter and the root of the composition, one machine `dev` Spwn made, and one
// `byhand` it did not; each command run on a machine is written.
function seamed(root: Root, ran: string[], askpass = ''): ReturnType<typeof rootCore> {
    return rootCore(undefined, lifter([runAsRoot], [raise('raise', 'pmset')]), {
        fleet: () => ({
            locate: async (_context, machine) => await Promise.resolve(machine),
            made: async (_context, name) => await Promise.resolve(name === 'dev'),
            run: async (_context, machine, command) => {
                ran.push(`${machine}: ${command.join(' ')}`);
                return await Promise.resolve({ exit: 0, output: '' });
            },
        }),
        root: rooted(root, askpass),
    });
}

const fetched = {
    answers: wire.document('', {}),
    errors: [],
    example: 'reader fetch dev',
    inputs: {},
    mark: 'reads',
    name: 'reader.fetch',
    summary: 'Read a file of the home of a machine.',
} as const;

// value: a part granted the files of one folder of the home, that reads one of them on the machine it is asked of.
function reader(): Extension {
    return {
        calls: [
            defineCall({
                declaration: fetched,
                run: async (context, machine) => {
                    await machine.read(context, 'notes', 'a.txt');
                    return {};
                },
                command: { on: 'machine', refuses: [] },
            }),
        ],
        grants: [homeFiles],
        home: ['notes'],
        name: 'reader',
        space: machineSpace,
        summary: 'A part of the proofs that reads a file of a home.',
    };
}

// value: a part granted to run on a machine alone, whose key reads a file of the home of the machine it is planned for.
function prober(): Extension {
    return {
        grants: [runOnMachine],
        keys: [
            defineKey({
                name: 'probe',
                wanted: wire.text(),
                plan: async (context, machine) => {
                    await machine.read(context, 'notes', 'a.txt');
                    return [];
                },
            }),
        ],
        name: 'prober',
        space: machineSpace,
        summary: 'A part of the proofs that runs a command as it plans.',
    };
}

// value: a part granted to run on a machine alone, whose key removes a file of the home of the machine it is planned
// for.
function remover(): Extension {
    return {
        grants: [runOnMachine],
        keys: [
            defineKey({
                name: 'sweep',
                wanted: wire.text(),
                plan: async (context, machine) => {
                    await machine.remove(context, 'notes', 'a.txt');
                    return [];
                },
            }),
        ],
        name: 'remover',
        space: machineSpace,
        summary: 'A part of the proofs that removes a file of a home as it plans.',
    };
}

// value: the words a key of the part refused in, planned on dev through the engine composed over that part alone.
async function plannedOnDev(part: Extension, name: string): Promise<string> {
    let keys: readonly Key[] = [];
    over(
        { started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                locate: async (_context, machine) => await Promise.resolve(machine),
            }),
            parts: ({ keys: handed }) => {
                keys = handed;
                return [];
            },
        },
        part,
    );
    const key = keys.find((one) => one.name === name);
    try {
        await key?.plan?.(background(), named('dev'), '"x"');
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('seam', () => {
    test('a plan on This Mac is refused before any child of a plan starts where no face names the program that asks the owner', async () => {
        // Given - the engine over the one root of its composition, handed no program to ask the owner through
        const [starts, hosts, ran]: [string[], string[], string[]] = [[], [], []];
        const core = seamed(counted(starts, hosts), ran);

        // When - a declared plan is asked on This Mac
        const refused = await refusedOf(core, 'lifter', 'lift', '--on', thisMac, 'raise');

        // Then - the host is asked with no program to ask the owner through, refuses, and starts nothing
        expect([refused.includes('system.root-refused'), hosts, starts, ran]).toStrictEqual([
            true,
            [''],
            [],
            [],
        ]);
        expect(refused).toContain('no face of Spwn on this Mac draws the question');
    });

    test('a plan on This Mac asks the owner through the program the face named at the composition root, by the child of a plan it starts', async () => {
        // Given - the engine over the one root of its composition, whose face names the program that asks the owner
        const [starts, hosts, ran]: [string[], string[], string[]] = [[], [], []];
        const core = seamed(counted(starts, hosts), ran, '/Applications/Spwn.app/ask');

        // When - a declared plan is asked on This Mac
        const refused = await refusedOf(core, 'lifter', 'lift', '--on', thisMac, 'raise');

        // Then - the host is made with that program and the child of the plan started; the proof's child cannot start, so the plan is refused and nothing ran
        expect([refused.includes('system.root-refused'), hosts, starts, ran]).toStrictEqual([
            true,
            ['/Applications/Spwn.app/ask'],
            ['started'],
            [],
        ]);
        expect(refused).not.toContain('no face of Spwn on this Mac draws the question');
    });

    test('a plan on a guest Spwn made runs each step behind `sudo -n --` over the machine own run', async () => {
        // Given - the engine over the one root of its composition
        const [starts, hosts, ran]: [string[], string[], string[]] = [[], [], []];
        const core = seamed(counted(starts, hosts), ran);

        // When - a declared plan is asked on dev, which Spwn made
        const refused = await refusedOf(core, 'lifter', 'lift', '--on', 'dev', 'raise');

        // Then - its steps then the steps that take them back ran in dev as root, and no host was made
        expect([refused, ran, hosts]).toStrictEqual([
            '',
            ['dev: sudo -n -- pmset -a 1', 'dev: sudo -n -- pmset -a 0'],
            [],
        ]);
    });

    test('a plan on a guest Spwn did not make is refused, and nothing runs there', async () => {
        // Given - the engine over the one root of its composition
        const [starts, hosts, ran]: [string[], string[], string[]] = [[], [], []];
        const core = seamed(counted(starts, hosts), ran);

        // When - a declared plan is asked on byhand, which the fleet says Spwn did not make
        const refused = await refusedOf(core, 'lifter', 'lift', '--on', 'byhand', 'raise');

        // Then - refused as not made, and nothing ran
        expect([refused.endsWith('system.not-made: byhand'), ran]).toStrictEqual([true, []]);
    });

    test('a fleet that says nothing of whether Spwn made a machine makes none: a plan on it is refused as not made', async () => {
        // Given - the engine over the one root of its composition and a fleet that gives no `made`
        const ran: string[] = [];
        const core = rootCore(undefined, lifter([runAsRoot], [raise('raise', 'pmset')]), {
            fleet: () => ({
                locate: async (_context, machine) => await Promise.resolve(machine),
                run: async (_context, machine, command) => {
                    ran.push(`${machine}: ${command.join(' ')}`);
                    return await Promise.resolve({ exit: 0, output: '' });
                },
            }),
            root: rooted(counted([], []), ''),
        });

        // When - a declared plan is asked on dev
        const refused = await refusedOf(core, 'lifter', 'lift', '--on', 'dev', 'raise');

        // Then - not made, and nothing ran
        expect([refused.endsWith('system.not-made: dev'), ran]).toStrictEqual([true, []]);
    });

    test('a far call a paired device asks never reaches root: the plan is refused before the port is asked', async () => {
        // Given - the engine over the one root of its composition and a part whose command a paired device may ask
        const [starts, hosts, ran, made]: [string[], string[], string[], string[]] = [
            [],
            [],
            [],
            [],
        ];
        const core = rootCore(
            undefined,
            lifter([runAsRoot], [raise('raise', 'pmset')], { far: true }),
            {
                fleet: () => ({
                    locate: async (_context, machine) => await Promise.resolve(machine),
                    made: async (_context, name) => {
                        made.push(name);
                        return await Promise.resolve(true);
                    },
                    run: async (_context, machine, command) => {
                        ran.push(`${machine}: ${command.join(' ')}`);
                        return await Promise.resolve({ exit: 0, output: '' });
                    },
                }),
                root: rooted(counted(starts, hosts), '/Applications/Spwn.app/ask'),
            },
        );

        // When - the paired device asks the plan on dev, then on This Mac
        const refused = [
            await refusedIn(far(), core, 'lifter', 'lift', '--on', 'dev', 'raise'),
            await refusedIn(far(), core, 'lifter', 'lift', '--on', thisMac, 'raise'),
        ];

        // Then - each refused in the words of root on This Mac's own engine; nothing ran, nothing was read or asked
        expect([
            refused.map((one) => one.endsWith(farSaid)),
            ran,
            made,
            hosts,
            starts,
        ]).toStrictEqual([[true, true], [], [], [], []]);
    });

    test('the port of root refuses a far caller whoever asks it, before it reads whether Spwn made the machine', async () => {
        // Given - the one port of root of the composition, as the Machinefile's carry is handed it
        const [starts, hosts, made]: [string[], string[], string[]] = [[], [], []];
        const port = rooted(
            counted(starts, hosts),
            '/Applications/Spwn.app/ask',
        )(async (_context, name) => {
            made.push(name);
            return await Promise.resolve(true);
        });

        // When - a paired device's context asks it for dev and for This Mac
        const said = [
            await refusal(async () => await port(far(), named('dev'))),
            await refusal(async () => await port(far(), named(thisMac))),
        ];

        // Then - each refused in the same words, and nothing was read or asked
        expect([said, made, hosts, starts]).toStrictEqual([
            [`system.root-refused: dev: ${farSaid}`, `system.root-refused: ${thisMac}: ${farSaid}`],
            [],
            [],
            [],
        ]);
    });

    test("a part that reads a file of the home of a guest reaches it through the guest's own commands, its folder and name handed as words, and is refused in the words of the files door; This Mac's has no door yet", async () => {
        // Given - the engine over a part granted one folder of the home, beside a guest dev that has no such file
        const ran: string[] = [];
        const core = rootCore(undefined, reader(), {
            fleet: () => ({
                locate: async (_context, machine) => await Promise.resolve(machine),
                run: async (_context, machine, command) => {
                    ran.push(
                        `${machine}: ${command.slice(0, 2).join(' ')} … ${command.slice(3).join(' ')}`,
                    );
                    return await Promise.resolve({ exit: 73, output: '' });
                },
            }),
        });

        // When - it reads a file of dev, then of This Mac
        const refused = [
            await refusedOf(core, 'reader', 'fetch', '--on', 'dev'),
            await refusedOf(core, 'reader', 'fetch', '--on', thisMac),
        ];

        // Then - dev ran one walk of its own shell and said no file; This Mac no door, nothing ran there
        expect([
            refused[0]?.endsWith('system.no-file: dev: notes/a.txt'),
            refused[1]?.endsWith(`system.no-door: ${thisMac}`),
            ran,
        ]).toStrictEqual([true, true, ['dev: /bin/sh -c … spwn-door notes a.txt']]);
    });

    test('a key of a part is planned through the handle of that part: what its grants refuse, its plan reaches nowhere', async () => {
        // Given - the key the engine gives for a part not granted the files of a home, whose plan reads one
        let keys: readonly Key[] = [];
        over(
            { started: { pid: 0, since: '', socket: '' } },
            {
                fleet: () => ({
                    locate: async (_context, machine) => await Promise.resolve(machine),
                }),
                parts: ({ keys: handed }) => {
                    keys = handed;
                    return [];
                },
            },
            prober(),
        );
        const probe = keys.find((key) => key.name === 'probe');

        // When - it is planned on dev
        let said = '';
        try {
            await probe?.plan?.(background(), named('dev'), '"x"');
        } catch (error) {
            said = error instanceof Error ? error.message : String(error);
        }

        // Then - the plan reached the machine through the part's own handle, which its grants refuse
        expect(said).toBe('extension.not-granted: prober: home-files');
    });

    test("a removal a key plans goes through the handle of its part, never the caller's machine: what its grants refuse removes nothing", async () => {
        // Given - the engine over a part not granted the files of a home, whose key removes one as it plans

        // When - the key is planned on dev
        const said = await plannedOnDev(remover(), 'sweep');

        // Then - refused by the part's own grants before the machine is asked to remove anything
        expect(said).toBe('extension.not-granted: remover: home-files');
    });
});
