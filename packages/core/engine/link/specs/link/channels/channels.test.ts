import {
    absentHere,
    absentThere,
    describing,
    differs,
    needsOff,
    on,
    tripped,
} from '../../../../../kernel/channel/channel.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { unpaired } from '../../../../device/contract/modes.ts';
import { forge } from '../../../__tests__/link/forged.ts';
import { forget, join, newMacOf, outcome, pairOf } from '../../../__tests__/link/linktest.ts';
import {
    asked,
    channelOf,
    code,
    document,
    pairedBuilds,
    peerOf,
    said,
    state,
} from '../../../__tests__/link/reading.ts';
import { note } from '../../../__tests__/link/specimen.ts';
import { badFrame, off, refused, undescribed } from '../../../contract/link.ts';

describe('channels', () => {
    // invariant: two equal builds open the link with every channel on, both ways.
    test('testTwoEqualBuildsTalkOnEveryChannel', async () => {
        // Given - two Macs on builds that describe every channel alike
        const [a, b] = await pairedBuilds();
        const families = ['notes', 'shelves', 'weather', 'vault', 'whoami'];

        // When - each dials the other
        const [ab, ba] = await join(a, b);
        const states = families.map((family) => [family, state(ab, family), state(ba, family)]);
        const read = await document(a, ab, 'notes.read');

        // Then - every channel is on from both sides, and a far call answers
        expect([ab.refused, ba.refused]).toStrictEqual([undefined, undefined]);
        expect(states).toStrictEqual(families.map((family) => [family, on, on]));
        expect(read).toBe('{"text":"milk"}');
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
        const states = [ab, ba].map((dialed) => [
            state(dialed, 'notes'),
            state(dialed, 'weather'),
            state(dialed, 'shelves') === on,
        ]);

        // Then - notes differs and shelves goes off with it on both sides, and only the weather ran
        expect([ab.refused, ba.refused]).toStrictEqual([undefined, undefined]);
        expect(states).toStrictEqual([
            [differs, on, false],
            [differs, on, false],
        ]);
        expect(codes).toStrictEqual(Array.from({ length: 4 }, () => off.code));
        expect(weatherRead).toBeUndefined();
        expect([...a.ran.names(), ...b.ran.names()]).toStrictEqual(['weather.read']);
    });

    // invariant: on the door's side, a frame sent past a dialer's own check, on a channel the door holds off, is refused
    // at the door before its handler runs, with the sentence that names the channel.
    test('testTheDoorRefusesACallOnAChannelItHoldsOff', async () => {
        // Given - b describes the notes otherwise, and a dialed b
        const [a, b] = await pairedBuilds({ alters: 'notes' });
        const [ab] = await join(a, b);

        // When - a writes a frame of the notes by hand, past its own check
        const answer = await forge(a, b, { input: '{}', name: 'notes.read' });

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
            const forged = await forge(a, b, { input: '{}', name });
            codes.push(
                code(await asked(a, ab, name)),
                code(await asked(b, ba, name)),
                forged.failure?.code ?? '',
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

    // invariant: where a mark differs, each side names the Mac whose Spwn is older, a guard's too, and never a field; the
    // door answers a description on a link a guard refused, and refuses a channel its build does not describe.
    test('testEachSideNamesTheMacToUpdate', async () => {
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
            const answer = await forge(g, h, {
                input: `{"channel":"${asking}"}`,
                name: describing,
            });
            descriptions.push(
                answer.failure === undefined ? channelOf(answer.document) : answer.failure.code,
            );
        }
        const refusals = [gh.refused, hg.refused].map((one) => [
            code(one),
            said(one).split('nothing passes. ')[1],
        ]);
        const ran = [...a.ran.names(), ...b.ran.names(), ...g.ran.names(), ...h.ran.names()];

        // Then - each side names mini, the older, as the Mac to update, for the guard too, and no handler ran
        const there = 'Update Spwn on mini: its 0.41.0 is older than the 0.42.0 of this Mac.';
        const here = 'Update Spwn on this Mac: its 0.41.0 is older than the 0.42.0 of studio.';
        expect([fromA.endsWith(there), fromB.endsWith(here)]).toStrictEqual([true, true]);
        expect(refusals).toStrictEqual([
            [refused.code, there],
            [refused.code, here],
        ]);
        expect(descriptions).toStrictEqual(['vault', 'weather', undescribed.code]);
        expect(ran).toStrictEqual([]);
    });

    // invariant: a channel one build lacks is off, "not in that build", and the rest stays on.
    test('testAChannelOnOneSideAloneIsOffAndTheRestOn', async () => {
        // Given - b lacks the weather
        const [a, b] = await pairedBuilds({ lacks: 'weather' });

        // When - the two dial each other
        const [ab, ba] = await join(a, b);
        const read = await asked(a, ab, 'notes.read');

        // Then - the weather is absent there from a and absent here from b, and the notes answer
        expect([ab.refused, ba.refused]).toStrictEqual([undefined, undefined]);
        expect([state(ab, 'weather'), state(ba, 'weather')]).toStrictEqual([
            absentThere,
            absentHere,
        ]);
        expect(read).toBeUndefined();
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

        // Then - the lie was believed at the hello, refused at the first answer, the notes tripped, the weather answers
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
        const read = await asked(a, updated, 'notes.read');

        // Then - the notes are on again, and answer
        expect(before).toBe(differs);
        expect(updated.refused).toBeUndefined();
        expect(state(updated, 'notes')).toBe(on);
        expect(read).toBeUndefined();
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
        const relayed = await forge(b, c, { input: '{}', name: 'notes.read' });

        // Then - c's notes are on, b's differ, and c's door does not know b
        expect(ac.refused).toBeUndefined();
        expect([state(ac, 'notes'), state(ab, 'notes')]).toStrictEqual([on, differs]);
        expect(relayed.failure?.code).toBe(unpaired.code);
    });
});
