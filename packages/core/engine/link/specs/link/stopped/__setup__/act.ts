import { bind } from '../../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../../kernel/call/call.ts';
import { stopOf, takesStop } from '../../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../../kernel/confirmation/context.ts';
import type { Dialed } from '../../../../composition.ts';
import type { Mac } from '../../__setup__/linktest.ts';
import { newMacOf, outcome, pairOf } from '../../__setup__/linktest.ts';
import { peerOf } from '../../__setup__/reading.ts';
import { anything, noInput } from '../../__setup__/specimen.ts';

// value: an act that lasts at the far Mac: its call, once it began and once it was told to stop, what lets it finish, how many times it was told to
// stop and what became of it there; `fail` makes it fail by itself.
export type Act = {
    ended: string;
    readonly fail: (why: string) => void;
    readonly finish: () => void;
    readonly handler: Handler;
    readonly heard: Promise<undefined>;
    readonly started: Promise<undefined>;
    told: number;
};

// value: an act that runs until it is let finish; one that can stop half way ends once it is told to, and one that
// cannot is told and goes on to its end.
export function act(halves: boolean): Act {
    const halt = new Error('what it began was taken back');
    const began = Promise.withResolvers<undefined>();
    const finished = Promise.withResolvers<undefined>();
    const halted = Promise.withResolvers<undefined>();
    const heard = Promise.withResolvers<undefined>();
    const run = async (context: Context): Promise<unknown> => {
        stopOf(context)?.addEventListener('abort', () => {
            held.told += 1;
            heard.resolve(undefined);
            if (halves) {
                takesStop(context);
                halted.reject(halt);
            }
        });
        began.resolve(undefined);
        try {
            await Promise.race([finished.promise, halted.promise]);
        } catch (error) {
            held.ended = error === halt ? 'stopped' : 'failed';
            throw error;
        }
        held.ended = 'finished';
        return { made: true };
    };
    const held: Act = {
        ended: 'running',
        fail: (why) => {
            finished.reject(new Error(why));
        },
        finish: () => {
            finished.resolve(undefined);
        },
        handler: bind(
            {
                answers: anything,
                errors: [],
                example: 'jobs run',
                far: true,
                inputs: noInput,
                mark: 'acts',
                name: 'jobs.run',
                summary: 'Run a job.',
            },
            run,
        ),
        heard: heard.promise,
        started: began.promise,
        told: 0,
    };
    return held;
}

// value: a call asked of the far Mac in the context given, and what it ended with: its document, or its failure.
export async function ending(
    mac: Mac,
    dialed: Dialed,
    context: Context,
    name = 'jobs.run',
): Promise<unknown> {
    let out: unknown;
    const failure = await outcome(
        (async (): Promise<void> => {
            const call = { answers: anything, name };
            out = await mac.link.ask(context, peerOf(dialed), call, noInput);
        })(),
    );
    return failure ?? out;
}

// value: two Macs paired both ways on builds that both run the job, b's the one that is asked, and how long a waits for
// a call told to stop.
export async function jobbed(job: Act, patience?: number): Promise<readonly [Mac, Mac]> {
    const adds = [job.handler];
    const a = await newMacOf('studio', '0.42.0', {
        adds,
        ...(patience === undefined ? {} : { patience }),
    });
    const b = await newMacOf('mini', '0.41.0', { adds });
    await pairOf(a, b);
    await pairOf(b, a);
    return [a, b];
}
