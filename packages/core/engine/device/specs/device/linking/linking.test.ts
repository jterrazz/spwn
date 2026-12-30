import { given, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { clock, now } from '../../../__tests__/device/fake.ts';
import { device } from '../../../__tests__/device/lines.ts';
import {
    ask,
    asked,
    code,
    list,
    newMac,
    pair,
    paired,
    written,
} from '../../../__tests__/device/mac.ts';
import { compose } from '../../../composition.ts';
import { presenting } from '../../../contract/presented.ts';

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

async function twoWriters(): Promise<void> {
    // Given - two writers sharing a device book
    const { here, reopen } = setup();
    const other = reopen();

    // When - try to reserve the same name concurrently
    const results = await Promise.all([asked(here, link, { name }), asked(other, link, { name })]);

    // Then - one link succeeds and the other reports a duplicate
    expect(results.map((row) => code(row.error)).toSorted()).toStrictEqual([
        '',
        'device.duplicate',
    ]);
}

async function rolledBack(): Promise<void> {
    // Given - a linked name and a book that changes after a trusted snapshot
    const { here, calls } = setup();
    await asked(here, link, { name });

    // When - pair under the linked name, then restore the old book and try both routes
    const collision = await pair(here, name, device(), '');
    await paired(here, 'phone', device());
    const copy = await written(here);
    const [head] = here.anchor.head();
    await paired(here, 'tablet', device());
    here.anchor.plant(head);
    here.shelf.plant('device.book', 'book', copy);
    const add = await asked(here, link, { name: 'desk' });
    const probe = await asked(here, reach, { device: name });

    // Then - the collision and the rollback both block writes and prevent any further probe
    expect([code(collision.error), code(add.error), code(probe.error)]).toStrictEqual([
        'device.duplicate',
        'device.rolled-back',
        'device.rolled-back',
    ]);
    expect(calls).toStrictEqual([target]);
}

async function preference(): Promise<void> {
    // Given - a device preference that may be absent, malformed or changed
    const { calls, here, state } = setup();
    const denied: string[] = [];

    // When - try each target for a new link and then for an existing one
    for (const host of [
        '',
        '-oProxyCommand=x',
        'user@host',
        'mini mac.local',
        'café.local',
        Array.from({ length: 4 }, () => 'a'.repeat(63)).join('.'),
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
    state.target = target;
    const saved = await asked(here, link, { name });
    const blocked: string[] = [];
    for (const host of ['-option', 'other.local', '']) {
        state.target = host;
        const result = await asked(here, reach, { device: name });
        blocked.push(code(result.error));
    }

    // Then - only the permitted destination is saved and dialled
    expect(denied).toStrictEqual([
        'device.door-closed',
        ...Array.from({ length: 10 }, () => 'device.bad-target'),
    ]);
    expect(saved.out).toStrictEqual({ name, target });
    expect(blocked).toStrictEqual([
        'device.bad-target',
        'device.door-closed',
        'device.door-closed',
    ]);
    expect(calls).toStrictEqual([target]);
}

async function oneProbe(): Promise<void> {
    // Given - a device whose availability can change between probes
    const { here, calls, reopen, state } = setup();
    state.online = false;

    // When - try offline, link online, reopen the book and check both states again
    const refused = await asked(here, link, { name });
    const before = await here.shelf.all(context);
    state.online = true;
    await asked(here, link, { name });
    const again = reopen();
    const listed = await list(again);
    const duplicate = await asked(again, link, { name });
    const online = await asked(again, reach, { device: name });
    state.online = false;
    const offline = await asked(again, reach, { device: name });
    const at = now.toISOString();
    const rows = await again.shelf.all(context);
    const documents = rows.map((row) => new TextDecoder().decode(row.document));

    // Then - the caller sees each live result while only the address survives reopening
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
}

async function forgetRoute(): Promise<void> {
    // Given - a linked device with an outbound address
    const { here } = setup();
    await asked(here, link, { name });

    // When - read the warning, confirm removal and try the same address
    const prompt = await ask(here.brick.calls, background(), 'devices.forget', { device: name });
    const forgot = await asked(here, 'devices.forget', { device: name });
    const unseen = await asked(here, reach, { device: name });

    // Then - the warning describes both cases and only the outbound route is removed
    expect(held(prompt.error)?.subject).toBe(
        'remove the outbound route to mini if linked, or revoke its access to this Mac through Spwn if paired. SSH access is unchanged.',
    );
    expect([forgot.out, code(unseen.error), here.anchor.writes]).toStrictEqual([
        { name },
        'device.unknown',
        0,
    ]);
}

async function localOnly(): Promise<void> {
    // Given - a paired phone can present its key to the local door
    const { here, calls } = setup();
    const phone = device();
    await paired(here, 'phone', phone);
    const door = here.brick.door(here.brick.calls);
    const far = presenting(context, phone);

    // When - request a link with different combinations of origin and consent
    const results = await Promise.all([
        asked(here, reach, { device: 'phone' }),
        asked(here, link, { name: 'phone' }),
        asked(here, link, { name: 'Bad' }),
        ask(here.brick.calls, withheld(context), link, { name }),
        ask(door, far, link, { name }),
        ask(door, far, reach, { device: name }),
    ]);

    // Then - all unattended or remote attempts are refused before any connection
    expect(results.map((result) => code(result.error))).toStrictEqual([
        'device.unaddressed',
        'device.duplicate',
        'device.bad-name',
        'device.unattended',
        'device.here-only',
        'device.here-only',
    ]);
    expect(calls).toStrictEqual([]);
}

async function unreadableAnchor(): Promise<void> {
    // Given - a paired name whose trust record is temporarily unreadable
    const { here, calls } = setup();
    const phone = device();
    const original = await paired(here, name, phone);
    here.anchor.unreadable = true;

    // When - try to link the name and then restore access to the record
    const blocked = await asked(here, link, { name });
    here.anchor.unreadable = false;
    const admitted = await here.brick.admit(context, phone, 'devices');
    const restored = await list(here);

    // Then - the existing name stays reserved, the key still works and no link is added
    expect(code(blocked.error)).toBe('device.duplicate');
    expect(calls).toStrictEqual([]);
    expect(admitted).toStrictEqual(original);
    expect(restored.linked).toBeUndefined();
}

async function ambiguousName(): Promise<void> {
    // Given - a paired device and a link that already share a name
    const { here } = setup();
    const phone = device();
    const original = await paired(here, name, phone);
    const row = JSON.stringify({ kind: 'device-address', name, target });
    here.shelf.plant('device.addresses', name, new TextEncoder().encode(row));

    // When - forget the shared name and reopen the listing
    const result = await asked(here, 'devices.forget', { device: name });
    const restored = await list(here);

    // Then - the ambiguous request leaves both records intact
    expect(code(result.error)).toBe('device.ambiguous');
    expect(restored.devices).toStrictEqual([original]);
    expect(restored.linked).toStrictEqual([{ name, target }]);
}

describe('linking', () => {
    test('a second writer cannot replace an address during the SSH probe', twoWriters);

    test('a label cannot name both a link and a key, and a rollback closes both calls', rolledBack);

    test('the preference gates every attempt, including a stored address', preference);

    test('try now dials once after restart and retains no diagnostic or build', oneProbe);

    test('forget removes an outbound route without touching the book', forgetRoute);

    test('only a local attended link can add a new name', localOnly);

    test('an unreadable anchor still reserves every paired name before SSH', unreadableAnchor);

    test('forget refuses a shared name and preserves both records', ambiguousName);
});
