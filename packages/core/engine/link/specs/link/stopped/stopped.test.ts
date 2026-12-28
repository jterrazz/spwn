import { readAnswer } from '../../../../../kernel/channel/channel.ts';
import { background, withStop } from '../../../../../kernel/confirmation/context.ts';
import { counted } from '../../../__tests__/link/forged.ts';
import { cutAll, dialOf, newMacOf, pairOf, reachOf } from '../../../__tests__/link/linktest.ts';
import type { Mac } from '../../../__tests__/link/linktest.ts';
import { asked, code, said } from '../../../__tests__/link/reading.ts';
import { act, ending, jobbed } from '../../../__tests__/link/stopped/act.ts';

afterEach(cutAll);

// value: what the door of a Mac answers the stop of a count, sent by hand by another.
async function stops(from: Mac, to: Mac, count: number): Promise<string> {
    const frame = counted(from, to, { input: JSON.stringify({ count }), name: 'link.stop' });
    const raw = await to.link.stop(background(), from.line, new TextEncoder().encode(frame));
    return readAnswer(new TextDecoder().decode(raw)).document;
}

describe('stopped', () => {
    // invariant: a person's stop reaches the far worker on the link that carries its call: the act ends there, the
    // answer says it ended without finishing and why, and the link still answers the next call.
    test('a call stopped half way ends on the far Mac, is said stopped, and leaves the link open', async () => {
        // Given - a reached b over ssh, and an act that can stop half way runs at b
        const job = act(true);
        const [a, b] = await jobbed(job);
        const ab = await reachOf(a, b, b.name);
        const [context, stop] = withStop(background());
        const ends = ending(a, ab, context);
        await job.started;

        // When - it is stopped at a, twice, and then another call is asked
        stop();
        stop();
        const ended = await ends;
        const next = await asked(a, ab, 'whoami.read');

        // Then - it ended at b, told once, and a says so with b's words
        expect([job.ended, job.told, code(ended)]).toStrictEqual(['stopped', 1, 'link.stopped']);
        expect(said(ended)).toContain('jobs.run on mini: ');
        expect(said(ended)).toContain('what it began was taken back');
        expect(next).toBeUndefined();
    });

    // invariant: an act that cannot stop half way is never cut: it is told, ends its step, and its answer is given.
    test('a call that cannot stop half way finishes, and its answer is given', async () => {
        // Given - an act that cannot stop half way runs at b
        const job = act(false);
        const [a, b] = await jobbed(job);
        const ab = await reachOf(a, b, b.name);
        const [context, stop] = withStop(background());
        const ends = ending(a, ab, context);
        await job.started;

        // When - it is stopped, then a second call goes behind it, then it finishes
        stop();
        const next = asked(a, ab, 'whoami.read');
        job.finish();
        const made = await ends;

        // Then - a is given what it made, and the call behind it answered
        expect(made).toStrictEqual({ made: true });
        expect([job.ended, await next]).toStrictEqual(['finished', undefined]);
    });

    // invariant: a call stopped while it waits behind another never leaves.
    test('a call stopped before it left is asked of nobody', async () => {
        // Given - an act runs at b, and a second call waits behind it
        const job = act(false);
        const [a, b] = await jobbed(job);
        const ab = await reachOf(a, b, b.name);
        const first = ending(a, ab, background());
        await job.started;
        const [context, stop] = withStop(background());
        const second = ending(a, ab, context, 'whoami.read');

        // When - the second is stopped, then the first finishes
        stop();
        job.finish();
        await first;

        // Then - the second never reached b
        expect([code(await second), b.ran.names()]).toStrictEqual(['link.unbegun', []]);
    });

    // invariant: a stop reaches only a call of its own device that runs: one not begun, one of another device and one
    // that ended change nothing, and the door says it was not running.
    test('a stop too early, of another device, twice or too late changes nothing and is answered', async () => {
        // Given - a runs an act at b, and laptop is paired with b too
        const job = act(false);
        const [a, b] = await jobbed(job);
        const c = await newMacOf('laptop', '0.42.0');
        await pairOf(c, b);
        await pairOf(b, c);
        const [ab] = [await dialOf(a, b), await dialOf(c, b)];
        const early = await stops(c, b, 1);
        const ends = ending(a, ab, background());
        await job.started;

        // When - laptop stops that count, a stops it twice by hand, and once more when it ended
        const other = await stops(c, b, 1);
        const before = job.told;
        const twice = [await stops(a, b, 1), await stops(a, b, 1)];
        job.finish();
        const made = await ends;
        const late = await stops(a, b, 1);

        // Then - only a's stops found it running, it was told once, and it finished
        const no = '{"running":false,"stopping":false}';
        const yes = '{"running":true,"stopping":false}';
        expect([early, other, before, late]).toStrictEqual([no, no, 0, no]);
        expect([twice, job.told, made]).toStrictEqual([[yes, yes], 1, { made: true }]);
    });

    // invariant: an act that cannot stop half way and fails by itself failed: its refusal is given as the far Mac's own,
    // and never as the work of the stop.
    test('a call that cannot stop half way and fails by itself is not said stopped', async () => {
        // Given - an act that cannot stop half way runs at b
        const job = act(false);
        const [a, b] = await jobbed(job);
        const ab = await reachOf(a, b, b.name);
        const [context, stop] = withStop(background());
        const ends = ending(a, ab, context);
        await job.started;

        // When - it is stopped, goes on, then fails
        stop();
        await job.heard;
        job.fail('the disk is full');
        const ended = await ends;

        // Then - a says what b said, and nothing of a stop
        expect([job.ended, code(ended)]).toStrictEqual(['failed', 'link.answered']);
        expect(said(ended)).toContain('the disk is full');
    });

    // invariant: what answers a stop answers nothing else: a call sent there is refused and never begins.
    test('a call sent where a stop is answered runs nothing', async () => {
        // Given - a dialed b
        const job = act(false);
        const [a, b] = await jobbed(job);
        await dialOf(a, b);

        // When - a frame that names a call is sent as a stop
        const frame = counted(a, b, { input: '{}', name: 'whoami.read' });
        const raw = await b.link.stop(background(), a.line, new TextEncoder().encode(frame));
        const { failure } = readAnswer(new TextDecoder().decode(raw));

        // Then - it is refused, and b ran nothing
        expect([failure?.code, b.ran.names()]).toStrictEqual(['call.unknown', []]);
    });
});
