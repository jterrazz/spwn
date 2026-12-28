import { settled } from '@spwn/test/double';

import { background } from '../../../kernel/confirmation/context.ts';
import { held } from '../../../kernel/failure/failure.ts';
import { fake } from '../../../machine/hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../machine/hypervisor/__tests__/environment/technology.adapter.ts';
import { bookOn, pinned } from '../../../machine/image/__tests__/image/images.ts';
import { own, reclaimable, store } from '../../../machine/image/composition.ts';
import { written as image } from '../../../machine/image/internal/infrastructure/own/record.ts';
import { Host } from '../../../machine/machine/internal/infrastructure/own/host.ts';
import { written } from '../../../machine/machine/internal/infrastructure/own/record.ts';
import { fleet, released } from '../__setup__/machines.ts';

const context = background();
const id = 'macos';
const day = 86_400_001;
const made = '2026-12-01T04:00:00Z';
const completed = '2026-12-01T04:00:00.500Z';
const bench = {
    guest: 'original',
    id,
    made,
    completed,
    image: 'base',
    name: id,
    system: 'linux',
    ephemeral: true,
};

async function setup(present = true) {
    const { shelf } = await fleet([]);
    const technology = new Technology(
        ...(present ? [{ name: id, running: false, identity: bench.guest }] : []),
    );
    technology.registry(pinned, 'macos');
    const opened = fake(technology);
    let elapsed = 0;
    const advance = () => {
        elapsed += day;
    };
    const given = {
        builds: {},
        recipes: undefined,
        shelf,
        clock: () => new Date(Date.parse(completed) + elapsed),
        open: async () => await Promise.resolve(opened),
        monotonic: () => elapsed,
    };
    const forgotten: string[] = [];
    const reopen = () => {
        const owner = new Host(given);
        owner.forget = {
            forget: async (_context, creation) => {
                forgotten.push(creation);
            },
        };
        return owner;
    };
    let host = reopen();
    await host.book.put(context, id, written(bench));
    const images = bookOn(shelf);
    const { claims } = reclaimable(given);
    const inspect = async () => {
        const [one] = await host.benches.inspect(context, claims);
        if (!one) {
            throw new Error('lost machine record');
        }
        return one.eligible;
    };
    const look = async () => {
        const [one] = await host.benches.inspect(context, claims);
        return one;
    };
    const night = async () => {
        const [one] = await host.benches.inspect(context, claims);
        return { gone: one?.gone, manual: one?.manual };
    };
    const remove = async () => {
        try {
            await host.benches.remove(context, bench, claims);
            return true;
        } catch {
            return false;
        }
    };
    const another = async () => {
        const [one] = await host.benches.inspect(context, claims);
        return one?.other;
    };
    const state = async () => {
        const [record] = await host.book.get(context, id);
        const [entry] = await images.get(context, id);
        const guests = await opened.guests(context);
        return [guests.map((one) => one.name), record?.made, entry?.name, [...forgotten]];
    };
    const restart = () => {
        host = reopen();
    };
    const manual = async () => {
        await host.delete(context, id);
    };
    return {
        look,
        list: async () => await host.machines(context),
        advance,
        another,
        inspect,
        state,
        images,
        opened,
        remove,
        restart,
        given,
        manual,
        night,
        technology,
    };
}

async function replaced() {
    const proof = await setup();
    await proof.inspect();
    await proof.opened.delete(context, id);
    const gap = await proof.list();
    proof.advance();
    await proof.opened.fetch(context, id, pinned);
    const first = [await proof.inspect(), await proof.remove(), await proof.state()];
    proof.restart();
    await proof.inspect();
    proof.advance();
    const later = [await proof.inspect(), await proof.remove(), await proof.state()];
    const kept = [false, false, [[id], made, undefined, []]];
    expect([gap, first, later]).toStrictEqual([[], kept, kept]);
}

async function missing() {
    const proof = await setup(false);
    const initial = await proof.inspect();
    proof.advance();
    await proof.opened.fetch(context, id, pinned);
    const first = await proof.inspect();
    proof.advance();
    const later = await proof.inspect();
    proof.restart();
    await proof.inspect();
    proof.advance();
    expect([
        initial,
        first,
        later,
        await proof.inspect(),
        await proof.remove(),
        await proof.state(),
    ]).toStrictEqual([false, false, false, false, false, [[id], made, undefined, []]]);
}

async function vanished() {
    const proof = await setup();
    await proof.inspect();
    proof.advance();
    const ready = await proof.inspect();
    await proof.opened.rename(context, id, 'another');
    const absent = await proof.remove();
    await proof.opened.rename(context, 'another', id);
    proof.advance();
    expect([
        ready,
        absent,
        await proof.inspect(),
        await proof.remove(),
        await proof.state(),
    ]).toStrictEqual([true, false, false, false, [[id], made, undefined, []]]);
}

async function mismatch() {
    const proof = await setup();
    await proof.inspect();
    proof.advance();
    const ready = await proof.inspect();
    await proof.opened.rename(context, id, 'MACOS');
    const changed = await proof.inspect();
    await proof.opened.rename(context, 'MACOS', id);
    proof.advance();
    const later = await proof.inspect();
    expect([ready, changed, later, await proof.remove(), await proof.state()]).toStrictEqual([
        true,
        false,
        false,
        false,
        [[id], made, undefined, []],
    ]);
}

async function fetched() {
    const proof = await setup();
    await proof.inspect();
    proof.advance();
    const ready = await proof.inspect();
    await proof.opened.delete(context, id);
    const update = own(proof.given).find((handler) => handler.meta().name === 'images.update');
    if (!update) {
        throw new Error('missing update');
    }
    await update.invoke(context, '{"image":"macos"}');
    const before = await proof.state();
    const eligible = await proof.inspect();
    const deleted = await proof.remove();
    const intact = [[id], made, id, []];
    expect([ready, before, eligible, deleted, await proof.state()]).toStrictEqual([
        true,
        intact,
        false,
        false,
        intact,
    ]);
}

async function interrupted() {
    const results = [];
    for (const manual of [true, false]) {
        const proof = await setup();
        await proof.inspect();
        proof.advance();
        const erase = proof.opened.delete.bind(proof.opened);
        Object.assign(proof.opened, {
            delete: async (...args: Parameters<typeof erase>) => {
                await erase(...args);
                throw new Error('interrupted after guest removal');
            },
        });
        const attempted = manual ? proof.manual() : proof.remove();
        await attempted.catch(() => undefined);
        const absent = await proof.state();
        proof.restart();
        await proof.opened.fetch(context, id, pinned);
        await proof.inspect();
        proof.advance();
        results.push([absent, await proof.inspect(), await proof.state()]);
    }
    const protectedGuest = [[[], made, undefined, []], false, [[id], made, undefined, []]];
    expect(results).toStrictEqual([protectedGuest, protectedGuest]);
}

async function damaged() {
    const results = [];
    for (const document of [
        new TextEncoder().encode('{}'),
        image({ name: id, fetched: '', source: pinned }),
    ]) {
        const proof = await setup();
        await proof.inspect();
        proof.advance();
        await proof.given.shelf.put(context, store.name, 'other', document);
        const blocked = await proof
            .inspect()
            .then(() => false)
            .catch(() => true);
        results.push([blocked, await proof.remove(), await proof.state()]);
    }
    const kept = [true, false, [[id], made, undefined, []]];
    expect(results).toStrictEqual([kept, kept]);
}

async function competing() {
    const decisions = [];
    for (const fetchedAt of ['', completed]) {
        const proof = await setup();
        await proof.inspect();
        proof.advance();
        const ready = await proof.inspect();
        await proof.images.put(
            context,
            id,
            image({ name: id, fetched: fetchedAt, source: pinned }),
        );
        const deleted = await proof.remove();
        decisions.push([ready, deleted, await proof.inspect(), await proof.state()]);
    }
    const kept = [true, false, false, [[id], made, id, []]];
    expect(decisions).toStrictEqual([kept, kept]);
}

// value: the night's proof alone: a guest that took the name is never offered, whatever its record still grants.
async function unproven() {
    const proof = await setup();
    await proof.inspect();
    await proof.opened.delete(context, id);
    await proof.opened.fetch(context, id, pinned);
    const seen = await proof.look();
    expect(seen).toMatchObject({ eligible: false, manual: true, stopped: false });
}

// value: the permission alone: once a night met another guest, the first one back under its name is proved again and
// still never offered, however long it stays.
async function withdrawn() {
    const proof = await setup();
    await proof.inspect();
    await proof.opened.rename(context, id, 'another');
    await proof.inspect();
    await proof.opened.rename(context, 'another', id);
    const back = await proof.look();
    proof.advance();
    const later = await proof.look();
    const kept = { eligible: false, manual: false, stopped: true };
    expect(back).toMatchObject({ ...kept, completed: '' });
    expect(later).toMatchObject(kept);
    const removed = await proof.remove();
    expect(removed).toBe(false);
}

async function departed() {
    const proof = await setup();
    await proof.inspect();
    await proof.opened.rename(context, id, 'another');
    const renamed = [await proof.night(), await proof.remove(), await proof.state()];
    await proof.opened.delete(context, 'another');
    const { bearer } = proof.technology;
    Object.assign(proof.technology, {
        bearer: async () => await Promise.reject(new Error('no answer')),
    });
    const unread = [await proof.night(), await proof.remove(), await proof.state()];
    Object.assign(proof.technology, { bearer });
    const gone = [await proof.night(), await proof.remove(), await proof.state()];
    expect([renamed, unread, gone]).toStrictEqual([
        [{ gone: false, manual: true }, false, [['another'], made, undefined, []]],
        [{ gone: false, manual: true }, false, [[], made, undefined, []]],
        [
            { gone: true, manual: false },
            true,
            [[], undefined, undefined, [`${id}@20261201T040000Z`]],
        ],
    ]);
}

async function known() {
    const proof = await setup();
    const before = await proof.another();
    await proof.opened.delete(context, id);
    await proof.opened.fetch(context, id, pinned);
    const after = await proof.another();
    proof.restart();
    const later = await proof.another();
    const refused = await proof
        .manual()
        .then(() => undefined)
        .catch(held);
    expect([before, after, later]).toStrictEqual([false, true, true]);
    expect([refused?.mode.code, await proof.state()]).toStrictEqual([
        'machine.not-ours',
        [[id], made, undefined, []],
    ]);
}

afterEach(settled);
describe('ownership', () => {
    afterEach(released);

    test(
        'a guest missing only during ordinary listing confers no age on its replacement',
        replaced,
    );

    test('a guest that took the name of a throwaway is not proved, and is never offered', unproven);

    test('a permission withdrawn by a night is never given back to the first guest', withdrawn);

    test('a night forgets a throwaway only once its guest is known to be gone', departed);

    test('a night that found another guest leaves a delete able to tell it is another', known);

    test('damaged or mismatched image records stop inspection and removal', damaged);

    test('a missing guest cannot confer its age on a new guest even across restart', missing);

    test('absence at final validation retires the observation', vanished);

    test('a folded match cannot restore evidence for a guest', mismatch);

    test('an interrupted removal cannot leave evidence for a new guest', interrupted);

    test(
        'an interrupted deletion followed by images.update cannot delete the replacement image',
        fetched,
    );

    test(
        'an image claim between inspection and removal protects even an unfinished fetch',
        competing,
    );
});
