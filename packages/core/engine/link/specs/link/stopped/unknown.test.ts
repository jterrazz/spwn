import { background, withCancel, withStop } from '../../../../../kernel/confirmation/context.ts';
import { cutAll, reachOf } from '../../../__tests__/link/linktest.ts';
import type { Mac } from '../../../__tests__/link/linktest.ts';
import { asked, code, said } from '../../../__tests__/link/reading.ts';
import { act, ending, jobbed } from '../../../__tests__/link/stopped/act.ts';
import { Wire } from '../../../__tests__/link/transport.adapter.ts';
import { UnansweredError } from '../../../internal/application/gateway/transport.ts';
import type { Transport } from '../../../internal/application/gateway/transport.ts';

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

// value: the way to a Mac that is told each stop and whose answer to it is the one given, none for one that never says.
function saying(from: string, to: Mac, answer?: string): Transport {
    const wire = new Wire(from, to);
    return {
        challenge: async (context) => await wire.challenge(context),
        greet: async (context, greeting) => await wire.greet(context, greeting),
        send: async (context, frame) => await wire.send(context, frame),
        stop: async (context, frame) => {
            await to.link.stop(context, from, frame);
            return answer === undefined
                ? await Promise.withResolvers<Uint8Array>().promise
                : new TextEncoder().encode(answer);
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
        expect(said(ended)).toContain('mini was asked to stop it');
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

    // invariant: a far Mac that never answers the stop holds nobody: the call is waited for no longer than any told to
    // stop, and the next one leaves.
    test('a call that ends refused while its stop is never answered is unanswered, and frees the line', async () => {
        // Given - a that waits a millisecond, and b that is told each stop and never answers one
        const job = act(true);
        const [a, b] = await jobbed(job, 1);
        const ab = await a.link.dial(background(), b.line, saying(a.line, b));
        const [context, stop] = withStop(background());
        const ends = ending(a, ab, context);
        await job.started;

        // When - the act is stopped, and another call goes behind it
        stop();
        const next = asked(a, ab, 'whoami.read');
        const ended = await ends;
        const answered = await next;

        // Then - a does not know what the stop did, says what b said, and the next call answered
        expect(code(ended)).toBe('link.unanswered');
        expect(said(ended)).toContain('mini did not say what became of the stop');
        expect(said(ended)).toContain('what it began was taken back');
        expect(answered).toBeUndefined();
    });

    test('a call that finished while its stop is never answered gives its answer', async () => {
        // Given - a that waits a millisecond, and b that is told each stop and never answers one
        const job = act(false);
        const [a, b] = await jobbed(job, 1);
        const ab = await a.link.dial(background(), b.line, saying(a.line, b));
        const [context, stop] = withStop(background());
        const ends = ending(a, ab, context);
        await job.started;

        // When - the act is stopped, and finishes all the same
        stop();
        job.finish();
        const ended = await ends;

        // Then - a is given what it made
        expect(ended).toStrictEqual({ made: true });
    });

    // invariant: a call is said stopped only on the word of a far Mac that it was running and ends by the stop.
    test.each([
        String.raw`{"document":"{\"running\":false,\"stopping\":false}"}`,
        String.raw`{"document":"{\"running\":false,\"stopping\":true}"}`,
        String.raw`{"document":"{\"running\":true}"}`,
        'no answer at all',
    ])('a call that failed is never said stopped on the word %s', async (word) => {
        // Given - an act at b, whose stops are answered that word
        const job = act(true);
        const [a, b] = await jobbed(job);
        const ab = await a.link.dial(background(), b.line, saying(a.line, b, word));
        const [context, stop] = withStop(background());
        const ends = ending(a, ab, context);
        await job.started;

        // When - it is stopped, and ends refused
        stop();
        const ended = await ends;

        // Then - a gives b's refusal as b's
        expect(code(ended)).toBe('link.answered');
        expect(said(ended)).toContain('what it began was taken back');
    });
});
