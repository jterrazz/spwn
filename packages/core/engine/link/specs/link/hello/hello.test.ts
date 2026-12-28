import { challengeSize, format } from '../../../../../kernel/channel/channel.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Key } from '../../../../device/__tests__/device/key.ts';
import { unpaired } from '../../../../device/contract/modes.ts';
import { forge, greeting, served } from '../../../__tests__/link/forged.ts';
import {
    dialOf,
    forget,
    join,
    newMacOf,
    outcome,
    pairOf,
} from '../../../__tests__/link/linktest.ts';
import type { Mac } from '../../../__tests__/link/linktest.ts';
import { asked, code, drawn, pairedBuilds, said } from '../../../__tests__/link/reading.ts';
import { Wire } from '../../../__tests__/link/transport.adapter.ts';
import {
    answered,
    badFrame,
    refused,
    replayed,
    unopened,
    unproved,
} from '../../../contract/link.ts';

type Made = {
    readonly challenge: Uint8Array;
    readonly door?: Mac;
    readonly format?: number;
    readonly key?: Key;
    readonly line?: string;
    readonly names?: string;
};

// value: the hello of a, signed for the door of b and the challenge given, unless the departures say otherwise: a line
// of another key, another key to sign, another door, another format, or a key named that is not the one that signed.
async function helloOf(a: Mac, b: Mac, made: Made): Promise<Uint8Array> {
    return await greeting({
        challenge: made.challenge,
        door: (made.door ?? b).line,
        format: made.format ?? format,
        hello: a.hello,
        key: made.key ?? a.key,
        line: made.line ?? a.line,
        names: made.names,
    });
}

// value: six hellos a forges at the door of b, each drawing a fresh challenge: one signed for c's key, one signed by
// c's key, one signed for another challenge, one signed for c's door, one signed for the format before, one signed by
// a that names c's key; for each, the code it was refused by and whether b's door answered nothing.
async function forgedHellos(
    a: Mac,
    b: Mac,
    c: Mac,
): Promise<readonly (readonly [string, boolean])[]> {
    const variants: readonly ((challenge: Uint8Array) => Promise<Uint8Array>)[] = [
        async (challenge) => await helloOf(a, b, { challenge, line: c.line }),
        async (challenge) => await helloOf(a, b, { challenge, key: c.key }),
        async () => await helloOf(a, b, { challenge: new Uint8Array(challengeSize) }),
        async (challenge) => await helloOf(a, b, { challenge, door: c }),
        async (challenge) => await helloOf(a, b, { challenge, format: format - 1 }),
        async (challenge) => await helloOf(a, b, { challenge, names: c.line }),
    ];
    const out: (readonly [string, boolean])[] = [];
    for (const made of variants) {
        const greeted = await b.link.greet(background(), a.line, await made(await drawn(b, a)));
        out.push([code(greeted.refused), greeted.hello === undefined]);
    }
    return out;
}

describe('hello', () => {
    // invariant: a frame that comes after its device was forgotten is refused, the link holds nothing of it from then
    // on, and a peer whose channel goes off answers nothing of it in the same tick.
    test('testALateFrameAfterAForgetIsRefused', async () => {
        // Given - a and b joined
        const [a, b] = await pairedBuilds();
        const [ab] = await join(a, b);

        // When - b forgets a and a asks, then b pairs a again and a writes a frame, then a forgets b and asks
        await forget(b, 'studio');
        const late = await asked(a, ab, 'whoami.read');
        await pairOf(b, a);
        const again = await forge(a, b, { input: '{}', name: 'whoami.read' });
        await forget(a, 'mini');
        const forgotten = await asked(a, ab, 'whoami.read');

        // Then - the late frame was answered unpaired, the hello of before is gone, and a holds no peer of b
        expect(code(late)).toBe(answered.code);
        expect(said(late)).toContain('device.unpaired');
        expect(again.failure?.code).toBe(unopened.code);
        expect(forgotten).toBeInstanceOf(Error);
        expect(a.link.peers()).toStrictEqual([]);
    });

    // invariant: a frame is answered once: the same bytes sent again are refused as `link.replayed` before the call is
    // looked at, and its handler ran once; a frame counted at or below the last one received is refused the same way.
    test('testAFrameReplayedIsRefused', async () => {
        // Given - a and b joined, and one call asked
        const [a, b] = await pairedBuilds();
        const [ab] = await join(a, b);
        const first = await asked(a, ab, 'whoami.read');

        // When - the last frame is sent again, a frame of the format before is sent, and a asks again
        const sent = a.wires.get('mini')?.sent() ?? [];
        const replay = await served(b, a.line, sent.at(-1) ?? '');
        const uncounted = await served(b, a.line, '{"call":"whoami.read","input":{}}');
        const ran = b.ran.names();
        const next = await asked(a, ab, 'whoami.read');

        // Then - the replay is refused, the old format is a bad frame, the handler ran once, and the next frame passes
        expect(first).toBeUndefined();
        expect(replay.failure?.code).toBe(replayed.code);
        expect(uncounted.failure?.code).toBe(badFrame.code);
        expect(ran).toStrictEqual(['whoami.read']);
        expect(next).toBeUndefined();
    });

    // invariant: a frame belongs to the hello it follows: once the dialer says hello again, a frame of the earlier hello
    // is refused as `link.replayed`, whatever its count.
    test('testAFrameOfAnEarlierHelloIsRefused', async () => {
        // Given - a and b joined, and one call asked
        const [a, b] = await pairedBuilds();
        const [ab] = await join(a, b);
        const first = await asked(a, ab, 'whoami.read');
        const earlier = a.wires.get('mini')?.sent() ?? [];

        // When - a says hello again, and the frame of the earlier hello is sent
        const again = await dialOf(a, b);
        const replay = await served(b, a.line, earlier.at(-1) ?? '');

        // Then - it is refused as following an earlier hello
        expect([first, again.refused]).toStrictEqual([undefined, undefined]);
        expect(replay.failure?.code).toBe(replayed.code);
        expect(replay.failure?.says).toContain('earlier hello');
    });

    // invariant: the first word of a key is a hello signed for a challenge its door drew: a key the book never paired is
    // drawn none; a hello with no challenge, one answering a challenge already answered, one that names another key than
    // the one the transport proved, one signed by another key, and one signed for another door or for the format before
    // are refused as `link.unproved`, unread, and leave no session.
    test('testAHelloIsProvedByTheKeyTheTransportProved', async () => {
        // Given - a and b paired, laptop paired at b, and a stranger
        const [a, b] = await pairedBuilds();
        const c = await newMacOf('laptop', '0.42.0');
        await pairOf(b, c);
        const stranger = await newMacOf('stranger', '0.42.0');

        // When - a stranger asks a challenge, a hello comes with none, six hellos come forged, then one proved twice
        const strangerDrawn = await outcome(b.link.challenge(background(), stranger.line));
        const none = await helloOf(a, b, { challenge: new Uint8Array() });
        const undrawn = await b.link.greet(background(), a.line, none);
        const forged = await forgedHellos(a, b, c);
        const hello = await helloOf(a, b, { challenge: await drawn(b, a) });
        const proved = await b.link.greet(background(), a.line, hello);
        const twice = await b.link.greet(background(), a.line, hello);
        const after = await forge(a, b, { input: '{}', name: 'whoami.read' });

        // Then - the stranger and the unchallenged hello were refused, every forged hello was unproved, the proved one passed
        expect([code(strangerDrawn), code(undrawn.refused)]).toStrictEqual([
            unpaired.code,
            unproved.code,
        ]);
        expect(forged).toStrictEqual(Array.from({ length: 6 }, () => [unproved.code, true]));
        expect([proved.refused, code(twice.refused)]).toStrictEqual([undefined, unproved.code]);
        expect(after.failure?.code).toBe(unopened.code);
        expect(b.ran.names()).toStrictEqual([]);
    });

    // invariant: a dialer that rewrites its signed greeting in flight, to another key or to a hello of the format before,
    // which counted no frame, is refused: the rewrite breaks the signature, and a hello of the format before, signed
    // whole, is refused by its format.
    test('testADowngradedHelloIsRefused', async () => {
        // Given - a and b paired, and a hello of the format before
        const [a, b] = await pairedBuilds();
        const older = '{"spwn":2,"link":"sha256:x"}';
        const carried = new Wire(a.line, b, (written) => {
            const at = written.indexOf('"key":');
            return `{"hello":${older},${written.slice(at)}`;
        });

        // When - a's hello is downgraded in flight, then a hello of the format before is signed whole, then two frames
        const downgraded = await a.link.dial(background(), b.line, carried);
        const signedWhole = await greeting({
            challenge: await drawn(b, a),
            door: b.line,
            format,
            hello: older,
            key: a.key,
            line: a.line,
        });
        const whole = await b.link.greet(background(), a.line, signedWhole);
        const frame = await forge(a, b, { input: '{}', name: 'whoami.read' });
        const uncounted = await served(b, a.line, '{"call":"whoami.read","input":{}}');

        // Then - the rewrite is unproved, the signed old hello is refused by its format, the frames too, nothing ran
        expect([
            code(downgraded.refused),
            code(whole.refused),
            frame.failure?.code,
            uncounted.failure?.code,
        ]).toStrictEqual(Array.from({ length: 4 }, () => refused.code));
        expect(said(downgraded.refused)).toContain('link.unproved');
        expect(said(whole.refused)).toContain(
            'its hello is format 2, and this build reads format 3',
        );
        expect(b.ran.names()).toStrictEqual([]);
    });

    // invariant: a Mac whose device key says one line and signs under another while it signs its hello dials none: the
    // dial is refused, naming the change, before the hello reaches the door.
    test('testAMacWhoseDeviceKeyChangesWhileItSignsDialsNone', async () => {
        // Given - a whose key signs under the line of another key, and b paired with it
        const other = await newMacOf('laptop', '0.42.0');
        const a = await newMacOf('studio', '0.42.0', { swaps: other.line });
        const b = await newMacOf('mini', '0.42.0');
        await pairOf(a, b);
        await pairOf(b, a);

        // When - a dials b
        const dialed = await dialOf(a, b);

        // Then - the dial is refused naming the change, and no peer is held
        expect([code(dialed.refused), dialed.peer]).toStrictEqual([refused.code, undefined]);
        expect(said(dialed.refused)).toContain('device key changed while it signed its hello');
    });

    // invariant: a device paired for some channels reaches those alone, through the book's door behind the link.
    test('testADeviceReachesTheChannelsItWasPairedForAlone', async () => {
        // Given - b lets a in for the weather alone
        const a = await newMacOf('studio', '0.42.0');
        const b = await newMacOf('mini', '0.42.0');
        await pairOf(a, b);
        await pairOf(b, a, 'weather');
        const [ab] = await join(a, b);

        // When - a asks the weather and the notes
        const weatherRead = await asked(a, ab, 'weather.read');
        const notesRead = await asked(a, ab, 'notes.read');

        // Then - the weather answers, and the notes are refused by b's book
        expect(weatherRead).toBeUndefined();
        expect(code(notesRead)).toBe(answered.code);
        expect(said(notesRead)).toContain('device.channel-off');
    });
});
