import { integration, refusedName } from '../kernel.specification.ts';
import { caseRoot, processOf } from './__setup__/emulated.ts';
import { drawn, fuzzedOn, gate } from './__setup__/fuzzed.ts';
import { loaded } from './__setup__/ground.ts';
import type { Door } from './__setup__/ground.ts';
import { parted, replayed } from './__setup__/replay.ts';
import type { Step } from './__setup__/steps.ts';

const systems = ['linux', 'darwin'] as const;

// invariant: the fuzz's own proofs that need no real kernel: what it draws never names a path from the root nor one
// that climbs, a descriptor is drawn among those an open gave, and the emulated kernel answers a seed's sequence the
// same each time, with no verb thrown.
describe('fuzz', () => {
    test.each(systems)(
        'no sequence drawn on the emulated %s kernel names a path from the root or one that climbs',
        async (system) => {
            // Given - the sequences of the gate's seeds, each drawn from what its run answered
            const runs = await Promise.all(
                gate().map(
                    async (seed) =>
                        await integration.call(
                            async (machines) =>
                                await fuzzedOn(machines[system], system, drawn(seed)),
                        ),
                ),
            );

            // Then - every name they hand a kernel is one under the run's folder
            const named = runs
                .flatMap((run) => run.value.steps)
                .flatMap((step) =>
                    Object.entries(step)
                        .filter(
                            ([key, value]) =>
                                typeof value === 'string' && key !== 'verb' && key !== 'text',
                        )
                        .map(([, value]) => refusedName(String(value))),
                );
            expect(named.filter((each) => each !== undefined)).toStrictEqual([]);
        },
    );

    test.each(systems)(
        'the emulated %s kernel is mostly asked what it may do, by descriptors an open gave',
        async (system) => {
            // Given - the gate's seeds, run on the emulated kernel
            const runs = await Promise.all(
                gate().map(
                    async (seed) =>
                        await integration.call(
                            async (machines) =>
                                await fuzzedOn(machines[system], system, drawn(seed)),
                        ),
                ),
            );

            // Then - fewer than one verb in four is told its descriptor is none, its asking wrong or its name absent
            const answers = runs.flatMap((run) => run.value.answers);
            const idle = new Set(['errno EBADF', 'errno EINVAL', 'errno ENOENT']);
            const refused = answers.filter((answer) => idle.has(answer)).length;
            expect(refused / answers.length).toBeLessThan(0.25);
        },
    );

    test('a name said to hold another file than its second name parts the two kernels', async () => {
        // Given - a file given a second name and both stated, on a door that tells the truth and one that lies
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
        const result = await integration.call(async ({ linux }) => {
            const root = caseRoot('linux');
            const owner = { gid: 20, uid: 501, umask: 0o022 };
            linux.lay(root, {}, owner);
            linux.lay(`${root}-door`, {}, owner);
            const kernel = processOf(linux);
            const door = await loaded(kernel, `${root}-door`);
            const truthful = await replayed({ door, kernel }, root, { steps });
            const lying: Door = {
                ...door,
                fstatat: async (dir, name, flags) => {
                    const told = await door.fstatat(dir, name, flags);
                    return name === 'b' && 'value' in told
                        ? { value: { ...told.value, ino: told.value.ino + 1n } }
                        : told;
                },
            };
            linux.lay(`${root}-lying`, {}, owner);
            const lied = await replayed({ door: lying, kernel }, `${root}-lying`, { steps });
            return [truthful.answers.slice(2), parted(truthful, lied)];
        });

        // Then - the truthful run says one file twice, and the lying one is caught at its fourth step
        expect(result.value).toStrictEqual([
            [
                'file #1 mode 100644 nlink 2 uid me size 0',
                'file #1 mode 100644 nlink 2 uid me size 0',
            ],
            'step 4 {"dir":0,"flags":[],"name":"b","verb":"fstatat"}: the real kernel answered file #1 mode 100644 nlink 2 uid me size 0, the emulated one file #2 mode 100644 nlink 2 uid me size 0',
        ]);
    });

    test.each(systems)(
        'the emulated %s kernel answers a seed the same each time',
        async (system) => {
            // Given - two runs of the same twenty seeds
            const seeds = gate().slice(0, 20);
            const first = await Promise.all(
                seeds.map(
                    async (seed) =>
                        await integration.call(
                            async (machines) =>
                                await fuzzedOn(machines[system], system, drawn(seed)),
                        ),
                ),
            );
            const again = await Promise.all(
                seeds.map(
                    async (seed) =>
                        await integration.call(
                            async (machines) =>
                                await fuzzedOn(machines[system], system, drawn(seed)),
                        ),
                ),
            );

            // Then - they say the same, step by step and tree by tree
            expect(again).toStrictEqual(first);
        },
    );
});
