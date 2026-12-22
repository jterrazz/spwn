import { background, withCancel, withStop } from '../../../../../kernel/confirmation/context.ts';
import { UnansweredError } from '../../../internal/application/gateway/transport.ts';
import type { Transport } from '../../../internal/application/gateway/transport.ts';
import { cutAll, reachOf } from '../__setup__/linktest.ts';
import type { Mac } from '../__setup__/linktest.ts';
import { asked, code, said } from '../__setup__/reading.ts';
import { Wire } from '../__setup__/transport.adapter.ts';
import { act, ending, jobbed } from './__setup__/act.ts';

afterEach(cutAll);

// value: the way to a Mac whose Spwn is older than the word that stops a call: its hello says no channel `link`, and
// its door is never asked one. Its call goes on when the way is cut, as over ssh.
function older(from: string, to: Mac): { readonly stops: () => number; way: Transport } {
    const wire = new Wire(from, to);
    let stops = 0;
    return {
        stops: () => stops,
        way: {
            challenge: async (context) => await wire.challenge(context),
            greet: async (context, greeting) => {
                const hello = new TextDecoder().decode(await wire.greet(context, greeting));
                return new TextEncoder().encode(
                    hello.replace(/"link":"sha256:[0-9a-f]+",(?="notes")/u, ''),
                );
            },
            send: async (context, frame) =>
                await Promise.race([
                    wire.send(context, frame),
                    new Promise<Uint8Array>((_resolve, reject) => {
                        context.signal.addEventListener('abort', () => {
                            reject(new UnansweredError('the context ended before a reply'));
                        });
                    }),
                ]),
            stop: async (context, frame) => {
                stops += 1;
                return await to.link.stop(context, from, frame);
            },
        },
    };
}

describe('unknown', () => {
    // invariant: a far Mac that was told and does not say the act ended leaves it unknown, never stopped.
    test('a call that goes on past the wait is said unanswered, told to stop, and still runs', async () => {
        // Given - a that waits a millisecond, and an act at b that cannot stop half way
        const job = act(false);
        const [a, b] = await jobbed(job, 1);
        const ab = await reachOf(a, b, b.name);
        const [context, stop] = withStop(background());
        const ends = ending(a, ab, context);
        await job.started;

        // When - it is stopped and never ends
        stop();
        const ended = await ends;
        const then = job.ended;
        job.finish();

        // Then - a does not know, says why, and the act was still running
        expect([code(ended), then]).toStrictEqual(['link.unanswered', 'running']);
        expect(said(ended)).toContain('mini was told to stop it');
    });

    // invariant: a line that is cut is no stop: the far Mac is told nothing and its act goes on.
    test('a call whose context ends is unanswered, and the act at the far Mac is told nothing', async () => {
        // Given - an act that can stop half way runs at b
        const job = act(true);
        const [a, b] = await jobbed(job);
        const ab = await reachOf(a, b, b.name);
        const [stoppable] = withStop(background());
        const [context, cut] = withCancel(stoppable);
        const ends = ending(a, ab, context);
        await job.started;

        // When - the asker goes with no stop
        cut();
        const ended = await ends;

        // Then - a does not know, and b was told nothing and runs
        expect([code(ended), job.told, job.ended]).toStrictEqual(['link.unanswered', 0, 'running']);
        expect(said(ended)).not.toContain('told to stop');
        job.finish();
    });

    // invariant: a Mac whose Spwn is older than the word answers every call as before, is never sent the word, and is
    // said unable to stop one.
    test('an older Mac answers its calls, is sent no stop, and is said not to know how', async () => {
        // Given - b on a build that has no channel for the word, and an act that runs there
        const job = act(true);
        const [a, b] = await jobbed(job);
        const { stops: sent, way } = older(a.line, b);
        const ab = await a.link.dial(background(), b.line, way);
        const read = await asked(a, ab, 'whoami.read');
        const [context, stop] = withStop(background());
        const ends = ending(a, ab, context);
        await job.started;

        // When - the act is stopped at a
        stop();
        const ended = await ends;

        // Then - the link was open, nothing was sent, the act goes on, and a says it could not be told
        expect([ab.refused, read, sent()]).toStrictEqual([undefined, undefined, 0]);
        expect([code(ended), job.ended]).toStrictEqual(['link.unanswered', 'running']);
        expect(said(ended)).toContain('the Spwn of mini does not know how to stop a call');
        job.finish();
    });
});
