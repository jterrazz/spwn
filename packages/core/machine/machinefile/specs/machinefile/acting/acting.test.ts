import { settled } from '@spwn/test/double';

import { defineKey } from '../../../../../extension/key.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import {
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

describe('acting', () => {
    afterEach(settled);

    // invariant: one apply at a time per machine: while an apply of the day acts, another apply or an update is
    // refused in words that say who acts, and once it ended the machine takes one again.
    test('while an apply acts on a machine, another is refused with words, and runs once it ended', async () => {
        // Given - a machine that follows a file whose one step waits once it runs
        const slow = waiting();
        const project = await projectOf();
        const library = repository('slow: hello\n');
        const part = compose(project.files, [slow.key], undefined, library);
        const dev = machineOf('dev', part);
        await dev.command('machinefile', 'follow', '--on', 'dev', '@studio/dev');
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

        // When - an apply waits in its step while another, an update and an unfollow are asked; then it ends, and one is asked again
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
        const unfollow = await dev.command('machinefile', 'unfollow', '--on', 'dev', '--yes');
        const during = slow.runs();
        slow.end();
        const [firstExit] = await first;
        const [later] = await apply();

        // Then - the second, an update and an unfollow were refused naming the apply, and the one asked after it ran
        expect([refusedOf(second), refusedOf(update), refusedOf(unfollow)]).toStrictEqual([
            'machinefile.applying: dev: an apply runs on it now',
            'machinefile.applying: dev: an apply runs on it now',
            'machinefile.applying: dev: an apply runs on it now',
        ]);
        expect([during, firstExit, later, slow.runs()]).toStrictEqual([1, 0, 0, 2]);
    });
});
