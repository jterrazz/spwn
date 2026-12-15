import { background, readingWithin } from '../../../../../kernel/confirmation/context.ts';
import { Beats, idleEvery } from '../../../internal/application/beats.ts';
import type { Job } from '../../../internal/application/life.ts';

async function settledTurns(): Promise<void> {
    for (let turn = 0; turn < 20; turn += 1) {
        await Promise.resolve();
    }
}

// value: the beats of one running machine, dev, on the one job given, each told sentence written down.
function beating(job: Job): {
    readonly beats: Beats;
    readonly told: string[];
    readonly tell: (said: string) => void;
} {
    const told: string[] = [];
    const beats = new Beats({
        jobs: [job],
        lane: { busy: () => false },
        names: async () => await Promise.resolve(['dev']),
        stopped: async () => await Promise.resolve(false),
    });
    return {
        beats,
        tell: (said) => {
            told.push(said);
        },
        told,
    };
}

// invariant: a job that acts (`acts` of the extension API's `Job`, the orchestrator's ruling B1 for SETUP-L6) runs as an
// act under its own bound: what it runs on a guest is given no reading's time, and it is cut at its bound alone, never
// at the 30 s of a job that reads.
describe('acting', () => {
    test('a job that acts is an act under its own bound: a step of it longer than a reading, and than 30 s, completes', async () => {
        // Given - a job that acts for an hour at most, whose one step waits for a release, writing down what it is given
        const given: string[] = [];
        const released: { release?: () => void } = {};
        const { beats, tell, told } = beating({
            acts: { bound: 3600 },
            name: 'night',
            run: async (context, machine) => {
                given.push(`${machine} ${String(readingWithin(context))}`);
                await new Promise<void>((resolve) => {
                    released.release = resolve;
                });
                given.push(`${machine} ended ${String(context.signal.aborted)}`);
            },
        });

        // When - dev is beaten at 1 min, the clock ticks at 2 min and 11 min, past any reading's bound, then it ends
        await beats.tick(background(), 0, tell);
        const first = beats.tick(background(), idleEvery, tell);
        await settledTurns();
        await beats.tick(background(), idleEvery + 60_000, tell);
        await beats.tick(background(), idleEvery + 600_000, tell);
        released.release?.();
        await first;

        // Then - the job was given no reading's time, was never cut, and ended
        expect([given, told]).toStrictEqual([['dev undefined', 'dev ended false'], []]);
    });

    test('a job that acts is cut at its own bound, and told', async () => {
        // Given - a job that acts for 120 s at most, which never ends unless cut
        const { beats, tell, told } = beating({
            acts: { bound: 120 },
            name: 'night',
            run: async (context) => {
                await new Promise<void>((resolve) => {
                    context.signal.addEventListener('abort', () => {
                        resolve();
                    });
                });
            },
        });

        // When - dev is beaten at 1 min, then the clock ticks at 2 min, within its bound, and at 3 min, at it
        await beats.tick(background(), 0, tell);
        const first = beats.tick(background(), idleEvery, tell);
        await settledTurns();
        await beats.tick(background(), idleEvery + 60_000, tell);
        const within = [...told];
        await beats.tick(background(), idleEvery + 120_000, tell);
        await first;

        // Then - it ran on within its bound, and was cut at it
        expect([within, told]).toStrictEqual([[], ['night on dev was cut at its bound of 120 s']]);
    });

    test('the jobs that read run before those that act, in one beat, so a long act cuts no reading of the beat', async () => {
        // Given - a job that acts listed before a job that reads, each writing down when it ran and how it ended
        const ran: string[] = [];
        const released: { release?: () => void } = {};
        const told: string[] = [];
        const beats = new Beats({
            jobs: [
                {
                    acts: { bound: 3600 },
                    name: 'night',
                    run: async () => {
                        ran.push('night');
                        await new Promise<void>((resolve) => {
                            released.release = resolve;
                        });
                    },
                },
                {
                    name: 'sample',
                    run: async () => {
                        ran.push('sample');
                        await Promise.resolve();
                    },
                },
            ],
            lane: { busy: () => false },
            names: async () => await Promise.resolve(['dev']),
            stopped: async () => await Promise.resolve(false),
        });
        const tell = (said: string): void => {
            told.push(said);
        };

        // When - dev is beaten at 1 min, the act runs on past the next tick, then ends
        await beats.tick(background(), 0, tell);
        const first = beats.tick(background(), idleEvery, tell);
        await settledTurns();
        await beats.tick(background(), idleEvery + 60_000, tell);
        released.release?.();
        await first;

        // Then - the reading ran first, and nothing was cut
        expect([ran, told]).toStrictEqual([['sample', 'night'], []]);
    });
});
