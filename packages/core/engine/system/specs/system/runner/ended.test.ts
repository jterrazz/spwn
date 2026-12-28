import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/runner.adapter.ts';
import { realKernel } from '../../../composition.ts';
import { interrupted, UnstartedError } from '../../../contract/errors.ts';
import type { Kernel } from '../../../contract/kernel.ts';
import { Runner } from '../../../internal/application/runner.ts';
import type { Sessions } from '../../../internal/application/runner.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/support/ending.ts';

const program = '/bin/sh';

// value: the real kernel, whose starts are counted and refused, so no process runs; `looked` is told as the program
// is looked for, before it would start.
function counting(looked: () => void): { readonly kernel: Kernel; readonly starts: () => number } {
    const base = realKernel(ending);
    let starts = 0;
    return {
        kernel: {
            ...base,
            boot: {
                ...base.boot,
                stat: async (path) => {
                    looked();
                    return await base.boot.stat(path);
                },
            },
            spawn: async () => {
                starts += 1;
                return await Promise.resolve({ errno: 2 });
            },
        },
        starts: () => starts,
    };
}

// invariant: a context that ended starts no program: the engine that stops ends its beats, and each program a beat
// still wanted would hold the stop for as long as it takes to start and to end.
describe('ended', () => {
    test.each<Sessions>(['own', 'shared'])(
        'a program asked once its context ended is never started, and answers as interrupted, in a session %s',
        async (sessions) => {
            // Given - a context that ended
            const [context, end] = withCancel(background());
            end();
            const { kernel, starts } = counting(() => undefined);

            // When - a program is run in it
            const told = await code(
                async () => await new Runner(kernel, sessions).run(context, { program }),
            );

            // Then - it is interrupted, and nothing was started
            expect([told, starts()]).toStrictEqual([interrupted.code, 0]);
        },
    );

    test('a program whose context ends while it is looked for is never started', async () => {
        // Given - a context that ends as the program is looked for
        const [context, end] = withCancel(background());
        const { kernel, starts } = counting(end);

        // When - the program is run in it
        const told = await code(async () => await new Runner(kernel).run(context, { program }));

        // Then - it is interrupted, and nothing was started
        expect([told, starts()]).toStrictEqual([interrupted.code, 0]);
    });

    test('every program never started says so to whoever asked it', async () => {
        // Given - a context that ended, and a kernel that refuses each start
        const [context, end] = withCancel(background());
        end();
        const runner = new Runner(counting(() => undefined).kernel);

        // When - a program is asked in it, one no folder holds, one of a bad environment, and one the kernel refuses
        const thrown = await Promise.allSettled([
            runner.run(context, { program }),
            runner.run(background(), { program: 'spwn-no-such-program' }),
            runner.run(background(), { env: ['no value'], program }),
            runner.run(background(), { program }),
        ]);

        // Then - each failure says nothing ran
        expect(
            thrown.map((one) => one.status === 'rejected' && one.reason instanceof UnstartedError),
        ).toStrictEqual([true, true, true, true]);
    });
});
