import type { Plan } from '../../../../../kernel/call/call.ts';
import { planning } from '../../../../../kernel/call/planning.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { clock } from '../../../__tests__/device/fake.ts';
import { device } from '../../../__tests__/device/lines.ts';
import {
    ask,
    asked,
    code,
    newMac,
    paired,
    restarted,
    written,
} from '../../../__tests__/device/mac.ts';
import type { Asked, Mac } from '../../../__tests__/device/mac.ts';
import { accepted, compose } from '../../../composition.ts';

const target = 'mini.tail.example';

// value: a Mac whose brick can reach another over SSH, and each host it connected to.
function linking(): { readonly mac: Mac; readonly reached: readonly string[] } {
    const mac = newMac();
    const reached: string[] = [];
    const brick = compose({
        ...mac,
        clock,
        connect: async (_context, host) => {
            reached.push(host);
            return await Promise.resolve('dev');
        },
        families: () => ['devices', 'needs'],
        target: async () => await Promise.resolve(target),
    });
    return { mac: { ...mac, brick }, reached };
}

async function plan(mac: Mac, name: string, input: unknown): Promise<Asked> {
    return await ask(mac.brick.calls, planning(background()), name, input);
}

function planned(out: unknown): out is Plan {
    return typeof out === 'object' && out !== null && 'steps' in out && 'writes' in out;
}

function stepsOf(answer: Asked): readonly string[] {
    if (answer.error !== undefined) {
        throw answer.error;
    }
    if (!planned(answer.out)) {
        throw new TypeError('the call answered no plan');
    }
    return answer.out.steps;
}

// value: every row the memory holds, as text.
async function rows(mac: Mac): Promise<string> {
    const held = await mac.shelf.all(background());
    return held
        .map((row) => `${row.store} ${row.key} ${new TextDecoder().decode(row.document)}`)
        .join('\n');
}

describe('planned', () => {
    test('a link planned names the host it would reach, and reaches nothing', async () => {
        // Given - a Mac that has linked none
        const { mac, reached } = linking();

        // When - a link is planned, with no word given
        const steps = stepsOf(await plan(mac, 'devices.link', { name: 'mini' }));

        // Then - the host is said, nothing was reached, and no address is kept
        expect(steps[0]).toBe(
            `connect to ${target} over SSH and ask the Spwn there which build it is`,
        );
        expect([reached, await rows(mac)]).toStrictEqual([[], '']);
    });

    test('a pairing planned says the key and every channel it would open, and asks nobody', async () => {
        // Given - a Mac that has paired none, and holds no key yet
        const { mac } = linking();
        const key = device();

        // When - a pairing is planned, then one of a name no device takes
        const answer = await plan(mac, 'devices.pair', { channels: '', key, name: 'phone' });
        const refused = await plan(mac, 'devices.pair', { channels: '', key, name: 'My Phone' });

        // Then - the owner is told they will be asked, what is let in and by what, and nothing is kept
        const steps = stepsOf(answer);
        expect(steps.slice(0, -1)).toStrictEqual([
            "make this Mac's key, which it does not hold yet",
            'ask you at this Mac',
        ]);
        expect(steps.at(-1)).toMatch(/^let phone \(SHA256:.+\) into this Mac by devices, needs$/u);
        expect(code(refused.error)).toBe('device.bad-name');
        expect([mac.key.made, mac.presence.reasons, await rows(mac)]).toStrictEqual([
            false,
            [],
            '',
        ]);
    });

    test("this Mac's key is made by asking for it, which its plan says before and its answer after", async () => {
        // Given - a Mac that holds no key
        const { mac } = linking();

        // When - its key is planned, asked twice, and planned again
        const before = await plan(mac, 'devices.key', {});
        const unmade = mac.key.made;
        const first = await asked(mac, 'devices.key', {});
        const second = await asked(mac, 'devices.key', {});
        const after = await plan(mac, 'devices.key', {});

        // Then - the plan made none and names it as written, the first asking made it, and the second found it
        expect([before.out, unmade]).toMatchObject([{ writes: ["this Mac's key"] }, false]);
        expect([first.out, second.out]).toMatchObject([{ made: true }, { made: false }]);
        expect(after.out).toMatchObject({ writes: [] });
    });

    test("this Mac's key is answered while a pairing waits for its owner's word", async () => {
        // Given - a pairing whose sheet is open, and nobody has answered it
        const shown = Promise.withResolvers<undefined>();
        const answered = Promise.withResolvers<undefined>();
        const mac = newMac();
        const brick = compose({
            ...mac,
            clock,
            families: () => ['devices'],
            presence: {
                ask: async () => {
                    shown.resolve(undefined);
                    await answered.promise;
                    return accepted;
                },
            },
        });
        const asking = { ...mac, brick };
        const pairing = asked(asking, 'devices.pair', {
            channels: '',
            key: device(),
            name: 'phone',
        });
        await shown.promise;

        // When - the key is asked, for no longer than a moment
        const key = await Promise.race([asked(asking, 'devices.key', {}), Bun.sleep(500)]);
        answered.resolve(undefined);
        const { error } = await pairing;

        // Then - it was answered while the sheet was open, and the pairing then landed
        expect(key).toMatchObject({ error: undefined, out: { made: false } });
        expect(code(error)).toBe('');
    });

    test('a pairing over a list changed outside Spwn says first who is let go, in its plan and on its sheet', async () => {
        // Given - a Mac that let phone, watch and lab in, its list then put back as it was before lab
        const before = newMac();
        await paired(before, 'phone', device());
        await paired(before, 'watch', device());
        const copy = await written(before);
        await paired(before, 'lab', device());
        before.shelf.plant('device.book', 'book', copy);
        const mac = restarted(before);
        const input = { channels: '', key: device(), name: 'tablet' };

        // When - a pairing is planned, then asked
        const steps = stepsOf(await plan(mac, 'devices.pair', input));
        const act = await asked(mac, 'devices.pair', input);

        // Then - the plan opens with the devices let go, and the sheet of the act says the same before what it lets in
        const again =
            'start the list of devices again, since it was changed outside Spwn, 2 on it let go: phone, watch';
        expect([steps[0], steps[1]]).toStrictEqual([again, 'ask you at this Mac']);
        expect(act.error).toBeUndefined();
        expect(mac.presence.reasons.at(-1)).toBe(`${again}; ${String(steps[2])}`);
    });

    test('a forgetting planned says whether a route or an admission goes, and changes neither', async () => {
        // Given - a Mac linked to mini, that let phone in
        const { mac } = linking();
        await asked(mac, 'devices.link', { name: 'mini' });
        await paired(mac, 'phone', device());
        const before = await rows(mac);

        // When - forgetting each is planned, then a device it does not know
        const route = stepsOf(await plan(mac, 'devices.forget', { device: 'mini' }));
        const admission = stepsOf(await plan(mac, 'devices.forget', { device: 'phone' }));
        const unknown = await plan(mac, 'devices.forget', { device: 'lab' });

        // Then - each says its own, and the book and the addresses are as they were
        expect(route[0]).toBe('forget the way from this Mac to mini');
        expect(admission[0]).toBe('stop phone from reaching this Mac by devices, needs');
        expect(code(unknown.error)).toBe('device.unknown');
        const after = await rows(mac);
        expect(after).toBe(before);
    });
});
