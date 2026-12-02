import { bind } from '../../../../../extension/bind.ts';
import { homeFiles, machineSpace, runAsRoot } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { createRoot, realKernel } from '../../../../system/composition.ts';
import type { Root, Start } from '../../../../system/contract/root.ts';
import { rooted } from '../../../composition.ts';
import { lifter, raise, refusedOf, rootCore } from './__setup__/lifter.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the one root of a composition, whose hosts start no child of a plan but count each start they are asked.
function counted(starts: string[], hosts: string[]): Root {
    const root = createRoot(kernel);
    const start: Start = async () => {
        starts.push('started');
        return await Promise.reject(new Error('no child of a plan in this proof'));
    };
    return {
        host: (askpass) => {
            hosts.push(askpass);
            return root.hostOf(start, askpass);
        },
        hostOf: root.hostOf,
    };
}

// value: the engine composed over the lifter and the root of the composition, one machine `dev` Spwn made, and one
// `byhand` it did not; each command run on a machine is written.
function seamed(root: Root, ran: string[]): ReturnType<typeof rootCore> {
    return rootCore(undefined, lifter([runAsRoot], [raise('raise', 'pmset')]), {
        fleet: () => ({
            locate: async () => {
                await Promise.resolve();
            },
            made: async (_context, name) => await Promise.resolve(name === 'dev'),
            run: async (_context, machine, command) => {
                ran.push(`${machine}: ${command.join(' ')}`);
                return await Promise.resolve({ exit: 0, output: '' });
            },
        }),
        root: rooted(root),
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
            bind(fetched, async (context, machine) => {
                await machine.read(context, 'notes', 'a.txt');
                return {};
            }),
        ],
        commands: [{ call: fetched.name, on: 'machine', refuses: [] }],
        grants: [homeFiles],
        home: ['notes'],
        name: 'reader',
        space: machineSpace,
        summary: 'A part of the proofs that reads a file of a home.',
    };
}

describe('the root seam', () => {
    test('a plan on This Mac is refused before any child of a plan starts while no face draws the question', async () => {
        // Given - the engine over the one root of its composition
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

    test('a part that reads a file of the home of a guest is refused: the engine holds no door to its files', async () => {
        // Given - the engine over a part granted one folder of the home
        const core = rootCore(undefined, reader());

        // When - it reads a file of dev
        const refused = await refusedOf(core, 'reader', 'fetch', '--on', 'dev');

        // Then - no door
        expect(refused.endsWith('system.no-door: dev')).toBe(true);
    });
});
