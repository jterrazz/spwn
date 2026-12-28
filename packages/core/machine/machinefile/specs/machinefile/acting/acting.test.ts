import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { moving } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import {
    fails,
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
} from '../../../__tests__/machinefile/proofs.ts';
import { repository } from '../../../__tests__/machinefile/repository.ts';
import { compose } from '../../../composition.ts';

// value: a key of the proof whose one step waits, once it runs, until the proof lets it end, and the count of its runs.
function waiting(): {
    readonly key: ReturnType<typeof defineKey>;
    readonly started: Promise<undefined>;
    readonly end: () => void;
    readonly runs: () => number;
} {
    let runs = 0;
    const { promise: started, resolve: start } = Promise.withResolvers<undefined>();
    const { promise: ended, resolve: end } = Promise.withResolvers<undefined>();
    const key = defineKey({
        name: 'slow',
        wanted: wire.text(),
        items: (wanted: string) => [wanted],
        prepare: async (_context, machine, wanted) =>
            await Promise.resolve({
                carry: async (context) => {
                    runs += 1;
                    start(undefined);
                    await ended;
                    const ran = await machine.run(context, 'say', wanted ?? '');
                    return [[{ does: `say ${wanted ?? ''}`, output: ran.output }], undefined];
                },
                removes: [],
                steps: [writes(`say ${wanted ?? ''}`, ['say', wanted ?? ''])],
            }),
    });
    return {
        end: () => {
            end(undefined);
        },
        key,
        runs: () => runs,
        started,
    };
}

// value: the beat of the job `nightly` at a time: what the job threw, if anything.
async function beat(part: Extension, machine: Machine, when: Date): Promise<string> {
    const nightly = (part.jobs ?? []).find((job) => job.name === 'nightly');
    try {
        await nightly?.run(background(), machine, when);
        return '';
    } catch (error) {
        return fails(error);
    }
}

describe('acting', () => {
    afterEach(settled);

    // invariant: one apply at a time per machine: while an apply of the day acts, another is refused in words that say
    // who acts, and the night due then is not taken, and is taken at a later beat of the same night once it ended.
    test('while an apply acts on a machine, another is refused with words, and the night waits for a later beat', async () => {
        // Given - a machine that follows a file whose one step waits once it runs, with a night at 03:00
        const slow = waiting();
        const project = await projectOf();
        const library = repository('slow: hello\n');
        const part = compose(project.files, [slow.key], undefined, library);
        const dev = machineOf('dev', part);
        await dev.command(
            'machinefile',
            'follow',
            '--on',
            'dev',
            '@studio/dev',
            '--nightly',
            '03:00',
        );
        await beat(part, dev, new Date('2026-12-01T12:00'));
        const digest = shownDigest(
            refusedOf(
                await dev.command('machinefile', 'apply', '--on', 'dev', '@studio/dev', '--yes'),
            ),
        );
        const apply = async (): ReturnType<typeof dev.command> =>
            await dev.command(
                'machinefile',
                'apply',
                '--on',
                'dev',
                '@studio/dev',
                '--seen',
                digest,
                '--yes',
            );

        // When - an apply waits in its step while another and an update are asked and the night comes; then it ends
        const first = apply();
        await slow.started;
        const second = await apply();
        const update = await dev.command(
            'machinefile',
            'update',
            '--on',
            'dev',
            '@studio/dev',
            '--yes',
        );
        const night = await beat(part, dev, new Date('2026-12-02T03:00'));
        const during = slow.runs();
        slow.end();
        const [firstExit] = await first;
        const later = await beat(part, dev, new Date('2026-12-02T03:01'));

        // Then - the second and an update were refused naming the apply; the night waited, and ran at the next beat
        expect([refusedOf(second), refusedOf(update)]).toStrictEqual([
            'machinefile.applying: dev: an apply runs on it now',
            'machinefile.applying: dev: an apply runs on it now',
        ]);
        expect([night, during, firstExit, later, slow.runs()]).toStrictEqual(['', 1, 0, '', 2]);
    });

    // invariant: what the night runs itself, its update then the apply of its plan, runs under the hold the night took,
    // in the context it took it in, and is never refused as another act; an apply of the day asked meanwhile is.
    test("the night's own update and apply run under its hold, and an apply of the day meanwhile is refused", async () => {
        // Given - a machine that follows a file whose key moves a tool by its update and whose one step waits once it runs
        const slow = waiting();
        const key = moving(slow.key, async (_context, machine) => {
            const step = writes('move the tool', ['move', 'tool']);
            return await Promise.resolve({
                carry: async (carrying) => {
                    const ran = await machine.run(carrying, ...step.run());
                    return [[{ does: step.does(), output: ran.output }], undefined];
                },
                removes: [],
                steps: [step],
            });
        });
        const project = await projectOf();
        const library = repository('slow: hello\n');
        const part = compose(project.files, [key], undefined, library);
        const dev = machineOf('dev', part);
        await dev.command(
            'machinefile',
            'follow',
            '--on',
            'dev',
            '@studio/dev',
            '--nightly',
            '03:00',
        );
        await beat(part, dev, new Date('2026-12-01T12:00'));
        const before = dev.ran.length;

        // When - the night comes and waits in the step of its apply while the day asks an apply; then the step ends
        const night = beat(part, dev, new Date('2026-12-02T03:00'));
        await slow.started;
        const day = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '@studio/dev',
            '--yes',
        );
        slow.end();
        const thrown = await night;

        // Then - the night moved the tool and ran its plan, refused nothing of its own, and the day's apply was refused
        expect(refusedOf(day)).toBe('machinefile.applying: dev: the night runs on it now');
        expect([thrown, dev.ran.slice(before), slow.runs()]).toStrictEqual([
            '',
            ['move tool', 'say hello'],
            1,
        ]);
    });
});
