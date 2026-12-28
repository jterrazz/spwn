import { background, readingWithin } from '../../../../../kernel/confirmation/context.ts';
import { minute, settledTurns, timers } from '../../../__tests__/engine/life/beating.ts';
import { Beats } from '../../../internal/application/beats.ts';
import type { Job } from '../../../internal/application/life.ts';

// value: the beats of one running machine, dev, on the jobs given, on timers moved by hand, each told sentence
// written down.
function beating(...jobs: readonly Job[]) {
    const told: string[] = [];
    const { after, pass, waiting } = timers();
    const beats = new Beats({
        after,
        jobs,
        lane: { busy: () => false },
        names: async () => await Promise.resolve(['dev']),
        stopped: async () => await Promise.resolve(false),
    });
    const tick = async (at: number): Promise<void> => {
        await beats.tick(background(), at * minute, (said) => {
            told.push(said);
        });
    };
    return { pass, tick, told, waiting };
}

// invariant: a job that acts (`acts` of the extension API's `Job`) runs as an act under its own bound: what it runs on
// a guest is given no reading's time, and it is cut at its bound alone, never at the 30 s of a job that reads.
describe('acting', () => {
    test('a job that acts is an act under its own bound: a step of it longer than a reading, and than 30 s, completes', async () => {
        // Given - a job that acts for an hour at most, whose one step waits for a release
        const given: string[] = [];
        const step = Promise.withResolvers<undefined>();
        const { pass, tick, told, waiting } = beating({
            acts: { bound: 3600 },
            every: 60,
            name: 'night',
            run: async (context, machine) => {
                given.push(`${machine} ${String(readingWithin(context))}`);
                await step.promise;
                given.push(`${machine} ended ${String(context.signal.aborted)}`);
            },
        });

        // When - it begins, ten minutes pass, past any reading's bound, then it ends
        await tick(0);
        const first = tick(1);
        await settledTurns();
        await pass(10 * minute);
        step.resolve(undefined);
        await first;

        // Then - it was given no reading's time, was never cut, ended, and left no timer behind
        expect([given, told]).toStrictEqual([['dev undefined', 'dev ended false'], []]);
        expect(waiting()).toBe(0);
    });

    test('a job that acts is cut at its own bound, and told', async () => {
        // Given - a job that acts for 120 s at most, which never ends unless cut
        const { pass, tick, told } = beating({
            acts: { bound: 120 },
            every: 60,
            name: 'night',
            run: async (context) => {
                await new Promise<void>((resolve) => {
                    context.signal.addEventListener('abort', () => {
                        resolve();
                    });
                });
            },
        });

        // When - it begins, then its bound passes
        await tick(0);
        const first = tick(1);
        await settledTurns();
        await pass(119_999);
        const within = [...told];
        await pass(1);
        await first;

        // Then - it ran on within its bound, and was cut at it
        expect([within, told]).toStrictEqual([[], ['night on dev was cut at its bound of 120 s']]);
    });

    test('the jobs that read run before those that act, in one beat, so a long act cuts no reading of the beat', async () => {
        // Given - a job that acts listed before a job that reads, each writing down when it ran
        const ran: string[] = [];
        const step = Promise.withResolvers<undefined>();
        const { tick, told } = beating(
            {
                acts: { bound: 3600 },
                every: 60,
                name: 'night',
                run: async () => {
                    ran.push('night');
                    await step.promise;
                },
            },
            {
                every: 60,
                name: 'sample',
                run: async () => {
                    ran.push('sample');
                    await Promise.resolve();
                },
            },
        );

        // When - the act runs on past the next beat, then ends
        await tick(0);
        const first = tick(1);
        await settledTurns();
        await tick(2);
        step.resolve(undefined);
        await first;

        // Then - the reading ran first, and nothing was cut
        expect([ran, told]).toStrictEqual([['sample', 'night'], []]);
    });
});
