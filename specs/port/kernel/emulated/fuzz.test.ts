import { settled } from '@spwn/emulate';
import { refusedName } from '@spwn/specs/systems/kernel';

import { caseRoot, machineOf, processOf } from '../__setup__/emulated.ts';
import { parted, replayed, sequenceOf } from '../__setup__/fuzz.ts';
import type { Step } from '../__setup__/fuzz.ts';
import { loaded } from '../__setup__/ground.ts';
import type { Door } from '../__setup__/ground.ts';

const longest = 32;

async function run(system: 'darwin' | 'linux', seed: number) {
    const machine = machineOf(system);
    const root = caseRoot(system);
    const owner = { gid: 20, uid: 501, umask: 0o022 };
    machine.lay(root, {}, owner);
    machine.lay(`${root}-door`, {}, owner);
    const kernel = processOf(machine);
    const door = await loaded(kernel, `${root}-door`);
    return await replayed(kernel, door, root, sequenceOf(seed, longest));
}

// invariant: the fuzz's own proofs that need no real kernel: what it draws never names a path from the root nor one
// that climbs, and the emulated kernel answers a seed's sequence the same each time, with no verb thrown.
describe('fuzz', () => {
    afterEach(settled);

    test('no drawn sequence names a path from the root or one that climbs', () => {
        // Given - the sequences of a thousand seeds
        const steps = Array.from({ length: 1000 }, (_each, at) =>
            sequenceOf(at + 1, longest),
        ).flat();

        // Then - every name they hand a kernel is one under the run's folder
        const named = steps.flatMap((step) =>
            Object.entries(step)
                .filter(
                    ([key, value]) => typeof value === 'string' && key !== 'verb' && key !== 'text',
                )
                .map(([, value]) => refusedName(String(value))),
        );
        expect(named.filter((each) => each !== undefined)).toStrictEqual([]);
    });

    test('a name said to hold another file than its second name parts the two kernels', async () => {
        // Given - a file given a second name and both stated, no step between them able to free a file, on a door that
        // tells the truth and on one that says the second name holds another file
        const steps: readonly Step[] = [
            {
                dir: 0,
                flags: ['O_NONBLOCK', 'O_RDWR', 'O_CREAT', 'O_NOFOLLOW'],
                mode: 0o644,
                name: 'a',
                verb: 'openat',
            },
            { dir: 0, from: 'a', to: 'b', verb: 'linkat' },
            { dir: 0, flags: [], name: 'a', verb: 'fstatat' },
            { dir: 0, flags: [], name: 'b', verb: 'fstatat' },
        ];
        const machine = machineOf('linux');
        const root = caseRoot('linux');
        const owner = { gid: 20, uid: 501, umask: 0o022 };
        machine.lay(root, {}, owner);
        machine.lay(`${root}-door`, {}, owner);
        const kernel = processOf(machine);
        const door = await loaded(kernel, `${root}-door`);
        const truthful = await replayed(kernel, door, root, steps);
        const lying: Door = {
            ...door,
            fstatat: async (dir, name, flags) => {
                const told = await door.fstatat(dir, name, flags);
                return name === 'b' && 'value' in told
                    ? { value: { ...told.value, ino: told.value.ino + 1n } }
                    : told;
            },
        };
        machine.lay(`${root}-lying`, {}, owner);
        const lied = await replayed(kernel, lying, `${root}-lying`, steps);

        // Then - the truthful run says one file twice, and the lying one is caught at its fourth step
        expect(truthful.answers.slice(2)).toStrictEqual([
            'file #1 mode 100644 nlink 2 uid me size 0',
            'file #1 mode 100644 nlink 2 uid me size 0',
        ]);
        expect(parted(truthful, lied, steps)).toBe(
            'step 4 {"dir":0,"flags":[],"name":"b","verb":"fstatat"}: the real kernel answered file #1 mode 100644 nlink 2 uid me size 0, the emulated one file #2 mode 100644 nlink 2 uid me size 0',
        );
    });

    test.each(['linux', 'darwin'] as const)(
        'the emulated %s kernel answers a seed the same each time',
        async (system) => {
            // Given - two runs of the same twenty seeds
            const seeds = Array.from({ length: 20 }, (_each, at) => at + 1);
            const first = await Promise.all(seeds.map(async (seed) => await run(system, seed)));
            const again = await Promise.all(seeds.map(async (seed) => await run(system, seed)));

            // Then - they say the same, step by step and tree by tree
            expect(again).toStrictEqual(first);
        },
    );
});
