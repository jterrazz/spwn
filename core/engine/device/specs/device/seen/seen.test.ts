import { planning } from '../../../../../kernel/call/planning.ts';
import { given, typed } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { shownAs } from '../../../../../kernel/confirmation/known.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { compose } from '../../../composition.ts';
import { clock } from '../__setup__/fake.ts';
import { device } from '../__setup__/lines.ts';
import { ask, code, list, newMac } from '../__setup__/mac.ts';
import type { Asked, Mac } from '../__setup__/mac.ts';

const link = 'devices.link';
const name = 'mini';

// value: a Mac whose stored host and whose families a proof changes, and each host it connected to.
function changing() {
    const mac = newMac();
    const reached: string[] = [];
    const state = { families: ['devices'], target: 'mini.example' };
    const brick = compose({
        ...mac,
        clock,
        connect: async (_context, host) => {
            reached.push(host);
            return await Promise.resolve('dev');
        },
        families: () => state.families,
        target: async () => await Promise.resolve(state.target),
    });
    return { mac: { ...mac, brick }, reached, state };
}

async function asks(mac: Mac, context: Context, call: string, input: unknown): Promise<Asked> {
    return await ask(mac.brick.calls, context, call, input);
}

function markOf({ error, out }: Asked): string {
    const planned = typeof out === 'object' && out !== null && 'seen' in out ? out.seen : '';
    return held(error)?.seen ?? (typeof planned === 'string' ? planned : '');
}

// value: a yes to what carried a mark, as a face with a button hands it.
function yesTo(seen: string): Context {
    const yes = given(background());
    return shownAs(yes, seen);
}

// value: the name typed at a question that carried a mark, as the command line hands it.
function answering(seen: string, word = name): Context {
    return typed(yesTo(seen), word);
}

describe('seen', () => {
    test('a link names the host this Mac keeps and connects to nothing until it is answered', async () => {
        // Given - a Mac that keeps a host its command does not say
        const { mac, reached } = changing();

        // When - a link is asked with no word, then answered by the name of the device
        const first = await asks(mac, background(), link, { name });
        const before = [...reached];
        const then = await asks(mac, answering(markOf(first)), link, { name });

        // Then - the question said the host and the command a script runs, and the answer names the host linked
        expect(code(first.error)).toBe('confirmation.needed');
        expect(first.error?.message).toContain(
            'the other Mac is mini.example. In a script: spwn devices link mini --yes',
        );
        expect([before, then.out, reached]).toStrictEqual([
            [],
            { name, target: 'mini.example' },
            ['mini.example'],
        ]);
    });

    test('a host changed since the question links nothing, and is asked again with the host there now', async () => {
        // Given - a question answered after the stored host changed
        const { mac, reached, state } = changing();
        const first = await asks(mac, background(), link, { name });
        state.target = 'other.example';

        // When - the word comes, typed or as a yes that carries the mark, then answers the question asked again
        const again = await asks(mac, answering(markOf(first)), link, { name });
        const pressed = await asks(mac, yesTo(markOf(first)), link, { name });
        const kept = await list(mac);
        const then = await asks(mac, answering(markOf(again)), link, { name });

        // Then - nothing was reached nor kept before the second answer
        expect([code(again.error), code(pressed.error), kept.linked]).toStrictEqual([
            'device.changed',
            'device.changed',
            undefined,
        ]);
        expect(again.error?.message).toContain('mini: the other Mac is other.example');
        expect([then.out, reached]).toStrictEqual([
            { name, target: 'other.example' },
            ['other.example'],
        ]);
    });

    test('a word with no mark runs as it did, and another name typed runs nothing', async () => {
        // Given - an older face, or a script, which sends a yes alone, and a person who types another name
        const { mac, reached } = changing();
        const seen = markOf(await asks(mac, background(), link, { name }));
        const other = await asks(mac, answering(seen, 'dev'), link, { name });

        // When - the yes comes
        const yes = await asks(mac, given(background()), link, { name });

        // Then - the yes linked the host kept, and the other name nothing
        expect(code(other.error)).toBe('confirmation.mismatch');
        expect([yes.out, reached]).toStrictEqual([
            { name, target: 'mini.example' },
            ['mini.example'],
        ]);
    });

    test('a family of calls added since the plan of a pairing is never opened by it', async () => {
        // Given - a pairing planned for every family, then a program that answers one more
        const { mac, state } = changing();
        const input = { channels: '', key: device(), name: 'phone' };
        const plan = await asks(mac, planning(background()), 'devices.pair', input);
        state.families = ['devices', 'machines'];

        // When - it is asked with the mark of that plan
        const asked = await asks(
            mac,
            yesTo(markOf(plan)),
            'devices.pair',
            input,
        );

        // Then - the owner's sheet never opened, nobody was let in, and what is there now is said
        expect([code(asked.error), mac.presence.reasons]).toStrictEqual(['device.changed', []]);
        expect(asked.error?.message).toContain('into this Mac by devices, machines');
        const { devices } = await list(mac);
        expect(devices).toStrictEqual([]);
    });

    test('a device forgotten and paired again with another key is not forgotten by the first question', async () => {
        // Given - phone paired, a question to forget it, then another device under that name
        const { mac } = changing();
        const yes = given(background());
        const paired = async () =>
            await asks(mac, yes, 'devices.pair', { channels: '', key: device(), name: 'phone' });
        await paired();
        const question = await asks(mac, background(), 'devices.forget', { device: 'phone' });
        await asks(mac, yes, 'devices.forget', { device: 'phone' });
        await paired();

        // When - the first question is answered
        const late = await asks(mac, answering(markOf(question), 'phone'), 'devices.forget', {
            device: 'phone',
        });

        // Then - the device there now stays
        expect([code(question.error), code(late.error)]).toStrictEqual([
            'confirmation.name-needed',
            'device.changed',
        ]);
        const { devices } = await list(mac);
        expect(devices.map((one) => one.name)).toStrictEqual(['phone']);
    });
});
