import { bind } from '../../../../../kernel/call/call.ts';
import type { Reads } from '../../../../../kernel/call/call.ts';
import {
    absentHere,
    absentThere,
    challengeSize,
    describing,
    differs,
    format,
    needsOff,
    on,
    readChallenge,
    tripped,
} from '../../../../../kernel/channel/channel.ts';
import type { State } from '../../../../../kernel/channel/channel.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Shown } from '../../../../device/contract/device.ts';
import { unpaired } from '../../../../device/contract/modes.ts';
import type { Key } from '../../../../device/specs/device/__setup__/key.ts';
import type { Dialed, Peer } from '../../../composition.ts';
import {
    answered,
    badFrame,
    local,
    off,
    refused,
    replayed,
    undescribed,
    unopened,
    unproved,
} from '../../../contract/link.ts';
import {
    askFar,
    askHere,
    counted,
    dialOf,
    forge,
    forget,
    greeting,
    join,
    newMacOf,
    note,
    outcome,
    pairOf,
    served,
    Wire,
} from '../__setup__/linktest.ts';
import type { Mac, Option } from '../__setup__/linktest.ts';

const decoder = new TextDecoder();

function code(error: unknown): string {
    return held(error)?.mode.code ?? '';
}

function said(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: two Macs paired both ways, every channel, b on the build the options make of a.
async function pairedBuilds(...options: Option[]): Promise<readonly [Mac, Mac]> {
    const a = await newMacOf('studio', '0.42.0');
    const b = await newMacOf('mini', '0.41.0', ...options);
    await pairOf(a, b);
    await pairOf(b, a);
    return [a, b];
}

function peerOf(dialed: Dialed): Peer {
    if (dialed.peer === undefined) {
        throw new Error(`no peer: ${said(dialed.refused)}`);
    }
    return dialed.peer;
}

function state(dialed: Dialed, family: string): State {
    return peerOf(dialed).verdict().of(family).state;
}

async function asked(mac: Mac, dialed: Dialed, name: string): Promise<unknown> {
    return await outcome(askFar(mac, dialed, name));
}

async function document(mac: Mac, dialed: Dialed, name: string): Promise<string> {
    return JSON.stringify(await askFar(mac, dialed, name));
}

// value: a challenge the door of b draws for a's key.
async function drawn(b: Mac, a: Mac): Promise<Uint8Array> {
    return readChallenge(decoder.decode(await b.link.challenge(background(), a.line))).challenge;
}

describe('link', () => {
    // invariant: two equal builds open the link with every channel on, both ways.
    test('testTwoEqualBuildsTalkOnEveryChannel', async () => {
        // Given - two Macs on builds that describe every channel alike
        const [a, b] = await pairedBuilds();

        // When - each dials the other
        const [ab, ba] = await join(a, b);

        // Then - every channel is on from both sides, and a far call answers
        expect([ab.refused, ba.refused]).toStrictEqual([undefined, undefined]);
        for (const family of ['notes', 'shelves', 'weather', 'vault', 'whoami']) {
            expect([family, state(ab, family), state(ba, family)]).toStrictEqual([family, on, on]);
        }
        await expect(document(a, ab, 'notes.read')).resolves.toBe('{"text":"milk"}');
    });

    // invariant: a plain channel that differs is off both ways, and so is every channel that needs it; a call on one is
    // refused before a frame leaves, no handler runs on either side, and every other channel answers.
    test('testAChannelThatDiffersIsOffBothWaysWithWhatNeedsIt', async () => {
        // Given - b describes the notes otherwise
        const [a, b] = await pairedBuilds({ alters: 'notes' });

        // When - the two dial each other, and ask the notes, the shelves and the weather
        const [ab, ba] = await join(a, b);
        const codes: string[] = [];
        for (const name of ['notes.read', 'shelves.read']) {
            codes.push(code(await asked(a, ab, name)), code(await asked(b, ba, name)));
        }
        const weatherRead = await asked(a, ab, 'weather.read');

        // Then - notes differs and shelves goes off with it on both sides, and only the weather ran
        expect([ab.refused, ba.refused]).toStrictEqual([undefined, undefined]);
        for (const dialed of [ab, ba]) {
            expect([state(dialed, 'notes'), state(dialed, 'weather')]).toStrictEqual([differs, on]);
            expect(state(dialed, 'shelves')).not.toBe(on);
        }
        expect(codes).toStrictEqual(Array.from({ length: 4 }, () => off.code));
        expect(weatherRead).toBeUndefined();
        expect([...a.ran.names(), ...b.ran.names()]).toStrictEqual(['weather.read']);
    });

    // invariant: on the door's side, a frame sent past a dialer's own check, on a channel the door holds off, is refused
    // at the door before its handler runs, with the sentence that names what differs.
    test('testTheDoorRefusesACallOnAChannelItHoldsOff', async () => {
        // Given - b describes the notes otherwise, and a dialed b
        const [a, b] = await pairedBuilds({ alters: 'notes' });
        const [ab] = await join(a, b);

        // When - a writes a frame of the notes by hand, past its own check
        const answer = await forge(a, b, a.line, 'notes.read', '{}');

        // Then - b's door refused it as off, naming the notes, and no handler ran
        expect(ab.refused).toBeUndefined();
        expect(answer.failure?.code).toBe(off.code);
        expect(answer.failure?.says).toContain('Notes');
        expect(b.ran.names()).toStrictEqual([]);
    });

    // invariant: a guard that differs refuses the whole link on both sides, and no call passes, whatever its channel.
    test('testAGuardThatDiffersRefusesTheWholeLink', async () => {
        // Given - b describes the guard otherwise
        const [a, b] = await pairedBuilds({ alters: 'vault' });

        // When - the two dial each other, and every channel is asked both ways and by hand at b's door
        const [ab, ba] = await join(a, b);
        const codes: string[] = [];
        for (const name of ['weather.read', 'vault.read', 'whoami.read']) {
            codes.push(
                code(await asked(a, ab, name)),
                code(await asked(b, ba, name)),
                (await forge(a, b, a.line, name, '{}')).failure?.code ?? '',
            );
        }

        // Then - the link is refused on both sides naming the vault, nothing passed, nothing ran, and no peer is open
        expect([code(ab.refused), code(ba.refused)]).toStrictEqual([refused.code, refused.code]);
        expect(said(ab.refused)).toContain('Vault differs between these two Macs');
        expect(codes).toStrictEqual(
            Array.from({ length: 3 }, () => [off.code, off.code, refused.code]).flat(),
        );
        expect(a.link.peers()).toStrictEqual([]);
        expect([...a.ran.names(), ...b.ran.names()]).toStrictEqual([]);
    });

    // invariant: where a mark differs, each side asks the other build's description of that channel, `link.describe`,
    // at the hello, and its sentence names the first place the two part, from its own side, a guard's too; the door
    // answers a description on a link a guard refused, and refuses a channel its build does not describe.
    test('testEachSideSaysWhereAChannelDiffersFromTheOthersDescription', async () => {
        // Given - a pair that differs on the notes, and a pair that differs on the guard
        const [a, b] = await pairedBuilds({ alters: 'notes' });
        const [ab, ba] = await join(a, b);
        const [g, h] = await pairedBuilds({ alters: 'vault' });
        const [gh, hg] = await join(g, h);

        // When - the notes are asked both ways, and h's door is asked three descriptions by hand
        const fromA = said(await asked(a, ab, 'notes.read'));
        const fromB = said(await asked(b, ba, 'notes.read'));
        const descriptions: string[] = [];
        for (const asking of ['vault', 'weather', 'ghost']) {
            const answer = await forge(g, h, g.line, describing, `{"channel":"${asking}"}`);
            descriptions.push(
                answer.failure === undefined
                    ? (JSON.parse(answer.document) as { channel: string }).channel
                    : answer.failure.code,
            );
        }

        // Then - each side says where the notes part, the guard's refusal names its place, and the door described what
        // its build holds alone, with no handler run
        expect(fromA).toContain('`notes.read` answers `pinned` there, not here');
        expect(fromB).toContain('`notes.read` answers `pinned` here, not there');
        for (const refusal of [gh.refused, hg.refused]) {
            expect(code(refusal)).toBe(refused.code);
            expect(said(refusal)).toContain('`vault.read` answers `granted` as');
        }
        expect(descriptions).toStrictEqual(['vault', 'weather', undescribed.code]);
        expect([
            ...a.ran.names(),
            ...b.ran.names(),
            ...g.ran.names(),
            ...h.ran.names(),
        ]).toStrictEqual([]);
    });

    // invariant: a channel one build lacks is off, "not in that build", and the rest stays on.
    test('testAChannelOnOneSideAloneIsOffAndTheRestOn', async () => {
        // Given - b lacks the weather
        const [a, b] = await pairedBuilds({ lacks: 'weather' });

        // When - the two dial each other
        const [ab, ba] = await join(a, b);

        // Then - the weather is absent there from a and absent here from b, and the notes answer
        expect([ab.refused, ba.refused]).toStrictEqual([undefined, undefined]);
        expect([state(ab, 'weather'), state(ba, 'weather')]).toStrictEqual([
            absentThere,
            absentHere,
        ]);
        await expect(asked(a, ab, 'notes.read')).resolves.toBeUndefined();
    });

    // invariant: a build that announces A's mark and answers another shape is caught by the strict reading of its first
    // answer: that channel trips off, with every channel that needs it, and the rest stays on.
    test('testAMarkThatLiesTripsItsChannelAtTheFirstAnswer', async () => {
        // Given - b announces a's notes and answers notes of another shape
        const [a, b] = await pairedBuilds({ lies: 'notes' });
        const [ab] = await join(a, b);
        const before = state(ab, 'notes');

        // When - a asks the notes as its own build reads them, then the notes and the weather again
        const lied = await outcome(
            a.link.ask(background(), peerOf(ab), { answers: note, name: 'notes.read' }, {}),
        );
        const tripping = [state(ab, 'notes'), state(ab, 'shelves')];
        const again = code(await asked(a, ab, 'notes.read'));
        const rest = await asked(a, ab, 'weather.read');

        // Then - the lie was believed at the hello, refused at the first answer, the notes tripped with the shelves, and
        // the weather still answers
        expect([ab.refused, before]).toStrictEqual([undefined, on]);
        expect(code(lied)).toBe(badFrame.code);
        expect(tripping).toStrictEqual([tripped, needsOff]);
        expect(again).toBe(off.code);
        expect(rest).toBeUndefined();
    });

    // invariant: an updated build is on again at the next hello, with nothing restarted.
    test('testAnUpdatedBuildIsOnAtTheNextHello', async () => {
        // Given - a and b differ on the notes
        const [a, b] = await pairedBuilds({ alters: 'notes' });
        const [ab] = await join(a, b);
        const before = state(ab, 'notes');

        // When - b is replaced by the same build as a, paired again under its name
        const again = await newMacOf('mini', '0.42.0');
        await pairOf(again, a);
        await forget(a, 'mini');
        await pairOf(a, again);
        const [updated] = await join(a, again);

        // Then - the notes are on again, and answer
        expect(before).toBe(differs);
        expect(updated.refused).toBeUndefined();
        expect(state(updated, 'notes')).toBe(on);
        await expect(asked(a, updated, 'notes.read')).resolves.toBeUndefined();
    });

    // invariant: three builds, A and B differing and A and C equal: C's channel stays on, and nothing of B reaches C
    // through A.
    test('testThreeBuildsAndNothingRelayed', async () => {
        // Given - a and b differ on the notes, a and c are equal
        const [a, b] = await pairedBuilds({ alters: 'notes' });
        const c = await newMacOf('laptop', '0.42.0');
        await pairOf(a, c);
        await pairOf(c, a);

        // When - a dials both, and b writes a frame to c's door
        const [ab] = await join(a, b);
        const [ac] = await join(a, c);
        const relayed = await forge(b, c, b.line, 'notes.read', '{}');

        // Then - c's notes are on, b's differ, and c's door does not know b
        expect(ac.refused).toBeUndefined();
        expect([state(ac, 'notes'), state(ab, 'notes')]).toStrictEqual([on, differs]);
        expect(relayed.failure?.code).toBe(unpaired.code);
    });

    // invariant: a frame that says it is local, or which device it comes from, is refused whole at the door.
    test('testAFrameThatSaysWhereItComesFromIsRefused', async () => {
        // Given - a and b joined
        const [a, b] = await pairedBuilds();
        const [ab] = await join(a, b);

        // When - three frames that say where they come from are served at b
        const codes: string[] = [];
        for (const frame of [
            '{"call":"whoami.read","input":{},"far":false}',
            '{"call":"whoami.read","input":{},"local":true}',
            `{"call":"whoami.read","input":{},"from":"${b.line}"}`,
        ]) {
            codes.push((await served(b, a.line, frame)).failure?.code ?? '');
        }

        // Then - each is a bad frame, and no handler ran
        expect(ab.refused).toBeUndefined();
        expect(codes).toStrictEqual([badFrame.code, badFrame.code, badFrame.code]);
        expect(b.ran.names()).toStrictEqual([]);
    });

    // invariant: who asks is the key the transport proved, known by the name this Mac's book gave it: a far Mac cannot
    // ask under another device's name, and a key no book holds is refused before anything is read.
    test('testAFarMacAsksUnderItsOwnNameAlone', async () => {
        // Given - a and b joined, and laptop paired at b
        const [a, b] = await pairedBuilds();
        const c = await newMacOf('laptop', '0.42.0');
        await pairOf(b, c);
        const [ab] = await join(a, b);

        // When - a asks who it is, a stranger says hello at b, and a's key names itself laptop
        const read = await document(a, ab, 'whoami.read');
        const stranger = await newMacOf('stranger', '0.42.0');
        const greeted = await b.link.greet(background(), stranger.line, new Uint8Array());
        const [type = '', blob = ''] = a.line.split(' ');
        const renamed = await forge(a, b, `${type} ${blob} laptop`, 'whoami.read', '{}');

        // Then - b reads a as studio both times, and refuses the stranger as unpaired
        expect(read).toBe('{"device":"studio"}');
        expect(code(greeted.refused)).toBe(unpaired.code);
        expect(renamed.document).toBe('{"device":"studio"}');
    });

    // invariant: a call not marked far is refused at the door before its handler runs, whatever the device was paired
    // for, and so is a call of the book.
    test('testALocalCallIsNeverReachedThroughTheLink', async () => {
        // Given - a and b joined
        const [a, b] = await pairedBuilds();
        await join(a, b);

        // When - a local call and two calls of the book are written by hand at b
        const codes: string[] = [];
        for (const name of ['notes.reset', 'devices.forget', 'devices.list']) {
            codes.push(
                (await forge(a, b, a.line, name, '{"device":"studio"}')).failure?.code ?? '',
            );
        }
        const shown = await askHere(b.devices, 'devices.show', { device: 'studio' });

        // Then - each is local, no handler ran, and the book still holds studio
        expect(codes).toStrictEqual([local.code, local.code, local.code]);
        expect(b.ran.names()).toStrictEqual([]);
        expect(shown.error).toBeUndefined();
    });

    // invariant: a far call whose input names a path of the Mac that answers is refused at the door as `link.local`
    // before its handler runs, on a channel the device was paired for, with the word given at the door or not, and so is
    // an input that does not read; the same call naming no path of this Mac is answered, accuses nobody, and asked at
    // this Mac it runs as it always did.
    test('testAPathOfThisMacIsNeverReachedThroughTheLink', async () => {
        // Given - two equal builds that both answer a far fetch whose input may name a path of the Mac that answers
        const fetched: string[] = [];
        const fetchInput = {
            from: { help: 'a path of this Mac, or shelf:<note>', how: 'argument', path: true },
        } as const;
        const declared: Reads<typeof fetchInput, { readonly text: string }> = {
            answers: note,
            errors: [],
            example: 'files fetch shelf:milk',
            far: true,
            here: (input) => !input.from.startsWith('shelf:'),
            inputs: fetchInput,
            mark: 'reads',
            name: 'files.fetch',
            summary: 'Fetch a file, or a note of a shelf.',
        };
        const fetch = bind(declared, async (_context, input) => {
            fetched.push(input.from);
            return await Promise.resolve({ text: input.from });
        });
        const a = await newMacOf('studio', '0.42.0', { adds: [fetch] });
        const b = await newMacOf('mini', '0.42.0', { adds: [fetch] });
        await pairOf(a, b);
        await pairOf(b, a);
        const [ab] = await join(a, b);

        // When - a fetches a note, then writes four inputs by hand, then one with the word given at the door
        const out = await a.link.ask(background(), peerOf(ab), declared, { from: 'shelf:milk' });
        const codes: string[] = [];
        for (const input of [
            '{"from":"/proof/someone/Documents/report.pdf"}',
            '{"from":"report.pdf"}',
            '{}',
            '{"from":1}',
        ]) {
            codes.push((await forge(a, b, a.line, 'files.fetch', input)).failure?.code ?? '');
        }
        const withWord = await served(
            b,
            a.line,
            counted(a, b, 'files.fetch', '{"from":"/proof/someone/.zshrc"}'),
            given(background()),
        );
        const throughTheLink = [...fetched];
        const here = await outcome(
            fetch.invoke(background(), '{"from":"/proof/someone/Documents/report.pdf"}'),
        );

        // Then - the note was fetched alone, every path refused as local, nobody accused, and the call runs here
        expect(out).toStrictEqual({ text: 'shelf:milk' });
        expect(codes).toStrictEqual([local.code, local.code, local.code, local.code]);
        expect(withWord.failure?.code).toBe(local.code);
        expect(b.tried.devices()).toStrictEqual([]);
        expect(throughTheLink).toStrictEqual(['shelf:milk']);
        expect(here).toBeUndefined();
    });

    // invariant: a frame that reaches nothing this Mac holds accuses nobody: a call this Mac does not have, a far call of
    // a channel the device was not paired for, a frame refused whole, a far call asked as a build asks it, and a key no
    // book holds. A frame that names a call answered at this Mac alone is told once per frame, as the device the proved
    // key is, under the book's name and fingerprint, whatever name its key line gives itself.
    test('testOnlyACallAnsweredHereAloneSaysADeviceTried', async () => {
        // Given - b lets a in for the weather alone, and a asked the weather
        const a = await newMacOf('studio', '0.42.0');
        const b = await newMacOf('mini', '0.42.0');
        await pairOf(a, b);
        await pairOf(b, a, 'weather');
        const [ab] = await join(a, b);
        const weatherRead = await asked(a, ab, 'weather.read');
        const serve = async (
            line: string,
            name: string,
            input: string,
            extra = '',
        ): Promise<void> => {
            const frame = counted(a, b, name, input);
            await served(b, line, extra === '' ? frame : `{${extra},${frame.slice(1)}`);
        };

        // When - five frames that reach nothing here are served, then two that name calls of this Mac alone
        await serve(a.line, 'notes.erase', '{}');
        await serve(a.line, 'notes.read', '{}');
        await serve(a.line, 'notes.reset', '{}', '"local":true');
        await serve(a.line, 'devices.forget', '{"device":"studio"}', `"from":"${b.line}"`);
        await serve((await newMacOf('stranger', '0.42.0')).line, 'notes.reset', '{}');
        const before = b.tried.devices();
        const [type = '', blob = ''] = a.line.split(' ');
        await serve(a.line, 'notes.reset', '{}');
        await serve(`${type} ${blob} laptop`, 'devices.forget', '{"device":"studio"}');
        const shown = await askHere(b.devices, 'devices.show', { device: 'studio' });
        const { fingerprint } = shown.out as Shown;

        // Then - nobody was accused by the first five, and studio twice by the last two, under the book's print
        expect(weatherRead).toBeUndefined();
        expect(before).toStrictEqual([]);
        expect(b.tried.devices().map((row) => [row.name, row.fingerprint])).toStrictEqual([
            ['studio', fingerprint],
            ['studio', fingerprint],
        ]);
        expect(b.ran.names()).toStrictEqual(['weather.read']);
    });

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
        const again = await forge(a, b, a.line, 'whoami.read', '{}');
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
        const signed = async (line: string, key: Key, challenge: Uint8Array): Promise<Uint8Array> =>
            await greeting(format, a.hello, line, key, b.line, challenge);

        // When - a stranger asks a challenge, a hello comes with none, five hellos come forged, then one proved twice
        const strangerDrawn = await outcome(b.link.challenge(background(), stranger.line));
        const undrawn = await b.link.greet(
            background(),
            a.line,
            await signed(a.line, a.key, new Uint8Array()),
        );
        const forged: [string, string, boolean][] = [];
        for (const [name, made] of [
            [
                "a hello that names laptop's key",
                async (one: Uint8Array) => await signed(c.line, a.key, one),
            ],
            [
                "a hello signed by laptop's key",
                async (one: Uint8Array) => await signed(a.line, c.key, one),
            ],
            [
                'a hello signed for another challenge',
                async () => await signed(a.line, a.key, new Uint8Array(challengeSize)),
            ],
            [
                "a hello signed for laptop's door",
                async (one: Uint8Array) =>
                    await greeting(format, a.hello, a.line, a.key, c.line, one),
            ],
            [
                'a hello signed for the format before',
                async (one: Uint8Array) =>
                    await greeting(format - 1, a.hello, a.line, a.key, b.line, one),
            ],
        ] as const) {
            const greeted = await b.link.greet(background(), a.line, await made(await drawn(b, a)));
            forged.push([name, code(greeted.refused), greeted.hello === undefined]);
        }
        const challenge = await drawn(b, a);
        const proved = await b.link.greet(
            background(),
            a.line,
            await signed(a.line, a.key, challenge),
        );
        const twice = await b.link.greet(
            background(),
            a.line,
            await signed(a.line, a.key, challenge),
        );
        const after = await forge(a, b, a.line, 'whoami.read', '{}');

        // Then - the stranger was drawn nothing, every forged hello was unproved and answered nothing, the proved one
        // passed, the same challenge did not pass twice, the last refusal left no session, and nothing ran
        expect(code(strangerDrawn)).toBe(unpaired.code);
        expect(code(undrawn.refused)).toBe(unproved.code);
        expect(forged.map(([, one, none]) => [one, none])).toStrictEqual(
            Array.from({ length: 5 }, () => [unproved.code, true]),
        );
        expect(proved.refused).toBeUndefined();
        expect(code(twice.refused)).toBe(unproved.code);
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
        const wire = new Wire(a.line, b, (written) => {
            const at = written.indexOf('"key":');
            return `{"hello":${older},${written.slice(at)}`;
        });

        // When - a's hello is downgraded in flight, then a hello of the format before is signed whole, then two frames
        const downgraded = await a.link.dial(background(), b.line, wire);
        const whole = await b.link.greet(
            background(),
            a.line,
            await greeting(format, older, a.line, a.key, b.line, await drawn(b, a)),
        );
        const frame = await forge(a, b, a.line, 'whoami.read', '{}');
        const uncounted = await served(b, a.line, '{"call":"whoami.read","input":{}}');

        // Then - the rewrite is unproved, the signed old hello is refused by its format, both frames are refused, and
        // nothing ran
        expect(code(downgraded.refused)).toBe(refused.code);
        expect(said(downgraded.refused)).toContain('link.unproved');
        expect(code(whole.refused)).toBe(refused.code);
        expect(said(whole.refused)).toContain(
            'its hello is format 2, and this build reads format 3',
        );
        expect(frame.failure?.code).toBe(refused.code);
        expect(uncounted.failure?.code).toBe(refused.code);
        expect(b.ran.names()).toStrictEqual([]);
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
