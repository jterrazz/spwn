import { given, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { presenting } from '../../../contract/presented.ts';
import { clock, now } from '../__setup__/fake.ts';
import { device } from '../__setup__/lines.ts';
import { ask, asked, code, list, newMac, pair, paired, written } from '../__setup__/mac.ts';

const link = 'devices.link';
const reach = 'devices.reach';
const name = 'mini';
const target = 'mini.tail.example';
const context = given(background());

function setup() {
    const mac = newMac();
    const calls: string[] = [];
    const state = { target, online: true };
    const reopen = () => ({
        ...mac,
        brick: compose({
            ...mac,
            clock,
            families: () => ['devices'],
            target: async () => await Promise.resolve(state.target),
            connect: async (_context, host) => {
                calls.push(host);
                if (!state.online) {
                    throw new Error('private diagnostic');
                }
                return await Promise.resolve('dev');
            },
        }),
    });
    return { calls, state, reopen, here: reopen() };
}

describe('linking', () => {
    test('a second writer cannot replace an address during the SSH probe', async () => {
        // Given - two compositions over the same shelf
        const { here, reopen } = setup();
        const other = reopen();
        // When - both try to save the same label at once
        const results = await Promise.all([
            asked(here, link, { name }),
            asked(other, link, { name }),
        ]);
        // Then - one succeeds
        expect(results.map((row) => code(row.error)).toSorted()).toStrictEqual([
            '',
            'device.duplicate',
        ]);
    });

    test('a label cannot name both a link and a key, and a rollback closes both calls', async () => {
        // Given - a route, and a book advanced from a saved copy
        const { here, calls } = setup();
        await asked(here, link, { name });
        const collision = await pair(here, name, device(), '');
        await paired(here, 'phone', device());
        const copy = await written(here);
        const [head] = here.anchor.head();
        await paired(here, 'tablet', device());
        here.anchor.plant(head);
        here.shelf.plant('device.book', 'book', copy);
        // When - either SSH call is asked after the rollback
        const add = await asked(here, link, { name: 'desk' });
        const probe = await asked(here, reach, { device: name });
        // Then - neither connects and no duplicate key was admitted
        expect([code(collision.error), code(add.error), code(probe.error)]).toStrictEqual([
            'device.duplicate',
            'device.rolled-back',
            'device.rolled-back',
        ]);
        expect(calls).toStrictEqual([target]);
    });

    test('the preference gates every attempt, including a stored address', async () => {
        // Given - a Mac with no target, then malformed host names
        const { calls, here, state } = setup();
        const denied: string[] = [];
        for (const host of [
            '',
            '-oProxyCommand=x',
            'user@host',
            'box.local\n',
            'a..b',
            'abc;true',
            'ssh://box',
            'a'.repeat(64),
        ]) {
            state.target = host;
            const result = await asked(here, link, { name });
            denied.push(code(result.error));
        }
        // When - a valid route is saved and its preference then changes
        state.target = target;
        const saved = await asked(here, link, { name });
        const blocked: string[] = [];
        for (const host of ['-option', 'other.local', '']) {
            state.target = host;
            const result = await asked(here, reach, { device: name });
            blocked.push(code(result.error));
        }
        // Then - only the one named host was dialed
        expect(denied).toStrictEqual([
            'device.door-closed',
            ...Array.from({ length: 7 }, () => 'device.bad-target'),
        ]);
        expect(saved.out).toStrictEqual({ name, target });
        expect(blocked).toStrictEqual([
            'device.bad-target',
            'device.door-closed',
            'device.door-closed',
        ]);
        expect(calls).toStrictEqual([target]);
    });

    test('try now dials once after restart and retains no diagnostic or build', async () => {
        // Given - the first connection fails, then the engine answers
        const { here, calls, reopen, state } = setup();
        state.online = false;
        const refused = await asked(here, link, { name });
        const before = await here.shelf.all(context);
        state.online = true;
        await asked(here, link, { name });
        const again = reopen();
        const listed = await list(again);
        const duplicate = await asked(again, link, { name });
        // When - the same engine answers once and fails once
        const online = await asked(again, reach, { device: name });
        state.online = false;
        const offline = await asked(again, reach, { device: name });
        const at = now.toISOString();
        const rows = await again.shelf.all(context);
        const documents = rows.map((row) => new TextDecoder().decode(row.document));
        // Then - the label and target alone survive
        expect([code(refused.error), before, code(duplicate.error)]).toStrictEqual([
            'device.unreached',
            [],
            'device.duplicate',
        ]);
        expect([calls, listed.linked]).toStrictEqual([
            [target, target, target, target],
            [{ name, target }],
        ]);
        expect(online.out).toStrictEqual({ name, at, answers: true, build: 'dev' });
        expect(offline.out).toStrictEqual({
            name,
            at,
            answers: false,
            says: 'Open Spwn on the other Mac and check SSH access.',
        });
        expect(documents).toStrictEqual([JSON.stringify({ kind: 'device-address', name, target })]);
    });

    test('forget removes an outbound route without touching the book', async () => {
        // Given - an outbound route with no sealed entry
        const { here } = setup();
        await asked(here, link, { name });
        // When - the owner forgets the route
        const forgot = await asked(here, 'devices.forget', { device: name });
        const unseen = await asked(here, reach, { device: name });
        // Then - no book has been written
        expect([forgot.out, code(unseen.error), here.anchor.writes]).toStrictEqual([
            { name },
            'device.unknown',
            0,
        ]);
    });

    test('only a local attended link can add a new name', async () => {
        // Given - a paired phone with no SSH target
        const { here, calls } = setup();
        const phone = device();
        await paired(here, 'phone', phone);
        const door = here.brick.door(here.brick.calls);
        const far = presenting(context, phone);
        // When - a collision, an invalid name, a night run and the phone ask
        const results = await Promise.all([
            asked(here, reach, { device: 'phone' }),
            asked(here, link, { name: 'phone' }),
            asked(here, link, { name: 'Bad' }),
            ask(here.brick.calls, withheld(context), link, { name }),
            ask(door, far, link, { name }),
            ask(door, far, reach, { device: name }),
        ]);
        // Then - nothing ran
        expect(results.map((result) => code(result.error))).toStrictEqual([
            'device.unaddressed',
            'device.duplicate',
            'device.bad-name',
            'device.unattended',
            'device.here-only',
            'device.here-only',
        ]);
        expect(calls).toStrictEqual([]);
    });
});
