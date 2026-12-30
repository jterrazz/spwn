import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import { Host } from '../../../internal/infrastructure/own/host.ts';
import { inventory, store, written } from '../../../internal/infrastructure/own/record.ts';

const context = background();
const empty = async () => await Promise.resolve(new Set<string>());
const day = 86_400_000;
const origin = Date.parse('2026-12-01T04:00:00.900Z');
const made = '2026-12-01T04:00:00Z';
const completed = new Date(origin).toISOString();
const old = {
    id: 'dev',
    guest: 'original',
    name: 'Lab',
    image: 'base',
    system: 'linux',
    ephemeral: true,
    made,
    completed,
};
const stopped = { name: 'dev', running: false, disk: 40 };
const running = { ...stopped, running: true };
const held = { ...old, id: 'keep', name: '  DeV ', ephemeral: false };

function proof() {
    const shelf = inProcess();
    const seen: string[] = [];
    const clock = { wall: origin, elapsed: 0 };
    const state: { guests: readonly Guest[] } = { guests: [stopped] };
    const technology = new Technology({ ...stopped, identity: old.guest });
    const opened = fake(technology);
    const host = new Host({
        shelf,
        clock: () => new Date(clock.wall),
        monotonic: () => clock.elapsed,
        open: async () => await Promise.resolve(opened),
    });
    Object.assign(opened, { guests: async () => await Promise.resolve(state.guests) });
    host.forget = {
        forget: async (_context, creation) => {
            seen.push(creation);
        },
    };
    const plant = (one: typeof old) => {
        shelf.plant(store.name, one.id, written(one));
    };
    const advance = (ms: number) => {
        clock.wall += ms;
        clock.elapsed += ms;
    };
    const inspect = async () => await host.benches.inspect(context, empty);
    const eligible = async () => {
        const [one] = await inspect();
        return one?.eligible;
    };
    const removed = () => [technology.asked().includes('delete dev'), seen];
    return { shelf, state, host, clock, advance, plant, inspect, eligible, removed, opened };
}

async function ready() {
    const given = proof();
    given.plant(old);
    await given.inspect();
    given.advance(day + 1);
    const [row] = await given.inspect();
    if (row === undefined) {
        throw new Error('missing bench');
    }
    return {
        ...given,
        remove: async () => {
            await given.host.benches.remove(context, row, empty);
        },
    };
}

async function refused(work: Promise<unknown>): Promise<boolean> {
    return await work.then(() => false).catch(() => true);
}

async function collisions() {
    // Given - two creation records collide after case folding
    const results = [];

    // When - read both possible orders and try to remove the bench
    for (const reverse of [false, true]) {
        const { plant, shelf, remove, removed } = await ready();
        plant(held);
        const list = shelf.list.bind(shelf);
        if (reverse) {
            Object.assign(shelf, {
                list: async (...args: Parameters<typeof list>) => {
                    const rows = await list(...args);
                    return rows.toReversed();
                },
            });
        }
        results.push([
            await refused(inventory(shelf, context)),
            await refused(remove()),
            removed(),
        ]);
    }
    const untouched = [true, true, [false, []]];

    // Then - inventory and removal both refuse the collision and neither record is erased
    expect(results).toStrictEqual([untouched, untouched]);
}

async function conflicts() {
    // Given - a stopped throwaway bench and several possible changes to its record or guest
    const results = [];
    const unknown = { ...stopped };
    Reflect.deleteProperty(unknown, 'running');

    // When - attempt cleanup with conflicting inventories and with a fresh matching pair
    for (const guests of [
        [running, stopped],
        [stopped, running],
        [stopped, stopped],
        [unknown],
        [running],
        [],
        [{ ...stopped, name: 'DEV' }],
    ]) {
        const { state, remove, removed } = await ready();
        state.guests = guests;
        results.push([await refused(remove()), removed()]);
    }
    for (const change of [
        { ephemeral: false },
        { made: '2026-11-30T00:00:00Z' },
        { completed: '2026-12-01T04:00:00.901Z' },
        { system: 'unread' },
    ]) {
        const { plant, remove, removed } = await ready();
        plant({ ...old, ...change });
        results.push([await refused(remove()), removed()]);
    }

    const { remove, removed } = await ready();
    await remove();

    // Then - only the exact unchanged guest and its matching claim are removed
    expect(results).toStrictEqual(Array.from({ length: 11 }, () => [true, [false, []]]));
    expect(removed()).toStrictEqual([true, ['dev@20261201T040000Z']]);
}

async function replacement() {
    // Given - a stopped bench whose name is reused by another creation
    const other = { ...old, made: '2026-12-01T04:00:01Z', completed: '2026-12-01T04:00:01.100Z' };
    const prior = await ready();

    // When - replace one record before removal and another while deletion is in flight
    prior.plant(other);
    await prior.inspect();
    prior.advance(day + 1);

    const eligible = await prior.eligible();
    const refusedPrior = await refused(prior.remove());
    const during = await ready();
    const erase = during.opened.delete.bind(during.opened);
    Object.assign(during.opened, {
        delete: async (...args: Parameters<typeof erase>) => {
            await erase(...args);
            during.plant(other);
        },
    });
    const guarded = await refused(during.remove());
    const [remaining] = await during.host.book.get(context, old.id);

    // Then - the stale request cannot remove the replacement or forget its new record
    expect([eligible, refusedPrior, prior.removed()]).toStrictEqual([true, true, [false, []]]);
    expect([guarded, remaining?.made, during.removed()]).toStrictEqual([
        true,
        other.made,
        [true, []],
    ]);
}

async function dates() {
    // Given - completion dates of different precision and two clocks that can advance separately
    const decisions = [];

    // When - try malformed times, then advance the clocks separately across the cutoff
    for (const date of [
        'broken',
        '2026-12-01',
        '2026-11-31T04:00:00.000Z',
        '2026-12-01T04:00:00Z',
        '2027-01-01T00:00:00.000Z',
        '2026-11-01T00:00:00.000Z',
        '',
    ]) {
        const { plant, advance, eligible } = proof();
        plant({ ...old, completed: date });
        await eligible();
        advance(day + 10);
        decisions.push(await eligible());
    }

    const { plant, clock, advance, eligible } = proof();
    plant(old);
    await eligible();
    clock.wall += day * 8;
    const jumped = await eligible();
    clock.wall = origin;
    clock.elapsed = day + 1;
    const slow = await eligible();
    clock.elapsed = 0;
    advance(day - 1);
    const before = await eligible();
    advance(1);
    const exact = await eligible();
    advance(1);
    const after = await eligible();

    // Then - a valid completion and more than a day on both clocks are required
    expect(decisions).toStrictEqual([false, false, false, false, false, false, false]);
    expect([jumped, slow, before, exact, after]).toStrictEqual([false, false, false, false, true]);
}

async function uncertain() {
    // Given - a recorded bench has already aged on the original host
    const { shelf, host, advance, eligible, plant, clock } = proof();
    plant(old);
    await eligible();
    advance(day + 1);

    // When - restart observation with and without a monotonic clock
    const restarted = new Host({
        shelf,
        open: host.open,
        clock: host.clock,
        monotonic: () => clock.elapsed,
    });
    const [fresh] = await restarted.benches.inspect(context, empty);
    const missing = new Host({ shelf, open: host.open, clock: host.clock });
    await missing.benches.inspect(context, empty);
    advance(day + 1);
    const [unknown] = await missing.benches.inspect(context, empty);
    const [observed] = await restarted.benches.inspect(context, empty);
    clock.elapsed = Number.NaN;

    // Then - only a full day observed since restart permits removal and a lost clock revokes it
    expect([
        fresh?.eligible,
        unknown?.eligible,
        observed?.eligible,
        await eligible(),
    ]).toStrictEqual([false, false, true, false]);
}

async function claims() {
    // Given - creation claims with missing, malformed or future dates
    const results = [];
    for (const date of ['broken', '2026-11-30', '2026-11-31T04:00:00Z', '2027-01-01T04:00:00Z']) {
        const { plant, advance, eligible } = proof();
        plant({ ...old, made: date });
        await eligible();
        advance(day + 1);
        results.push(await eligible());
    }

    // Then - none of those claims allows the bench to be removed
    expect(results).toStrictEqual([false, false, false, false]);
}

async function delayed() {
    // Given - a guest that takes time to finish cloning
    const shelf = inProcess();
    const technology = new Technology({ name: 'base', disk: 40 });
    let time = 0;
    const host = new Host({
        shelf,
        clock: () => new Date(origin + time),
        monotonic: () => time,
        pressure: async () => {
            time += day + 500;
            return '';
        },
        open: async () => await Promise.resolve(fake(technology)),
    });

    // When - create the bench and inspect it on either side of one day after completion
    await host.create(context, {
        name: 'dev',
        id: 'dev',
        image: 'base',
        mounts: [],
        ephemeral: true,
        network: 'nat',
        size: { cpus: 0, disk: 40, memory: 0 },
    });
    const [one] = await host.book.get(context, 'dev');

    const finished = new Date(origin + time).toISOString();
    time += day - 1;
    const [young] = await host.benches.inspect(context, empty);
    time += 2;
    const [aged] = await host.benches.inspect(context, empty);

    // Then - the claim keeps its creation time and cleanup eligibility starts at completion
    expect([one?.made, one?.completed]).toStrictEqual([made, finished]);
    expect([young?.eligible, aged?.eligible]).toStrictEqual([false, true]);
}

describe('benches', () => {
    test('a missing guest cannot make a replacement record disappear under an earlier decision', async () => {
        // Given - the replacement used the same id in the same second, then left the host
        const { host, opened, plant, remove, removed, state } = await ready();
        const next = { ...old, guest: 'next', completed: '2026-12-01T04:00:00.950Z' };
        plant(next);
        state.guests = [];
        Object.assign(opened, { bearer: async () => '' });

        // Then - the earlier decision cannot forget this creation or its related records
        const rejected = await refused(remove());
        const [record] = await host.book.get(context, old.id);
        expect([rejected, record?.guest, record?.completed, removed()]).toStrictEqual([
            true,
            'next',
            next.completed,
            [false, []],
        ]);
    });

    test('losing completion does not let a missing guest inherit an earlier decision', async () => {
        // Given - a replacement also lost its completion while the first decision was pending
        const { host, opened, plant, remove, removed, state } = await ready();
        plant({ ...old, guest: 'next', completed: '' });
        state.guests = [];
        Object.assign(opened, { bearer: async () => '' });

        // Then - only the first guest was inspected and the new record stays
        const rejected = await refused(remove());
        const [record] = await host.book.get(context, old.id);
        expect([rejected, record?.guest, removed()]).toStrictEqual([true, 'next', [false, []]]);
    });

    test('a second complete inspection of a missing guest forgets its own record alone', async () => {
        // Given - the mark kept for a throwaway stands in no folder and the list is complete
        const { host, inspect, opened, removed, state } = await ready();
        state.guests = [];
        Object.assign(opened, { bearer: async () => '' });
        const [seen] = await inspect();
        if (seen === undefined) {
            throw new Error('Missing bench');
        }

        // When - the night asks to remove the bench it actually inspected
        await host.benches.remove(context, seen, empty);

        // Then - only that creation is forgotten and no guest is deleted
        const [record] = await host.book.get(context, old.id);
        expect([seen.gone, record, removed()]).toStrictEqual([
            true,
            undefined,
            [false, ['dev@20261201T040000Z']],
        ]);
    });

    test('an ambiguous guest list makes no changes to any saved record', async () => {
        // Given - two entries disagree about whether the same guest is running
        const { host, inspect, state } = await ready();
        state.guests = [running, stopped];

        // Then - the incomplete inspection cannot consume the completion evidence
        const rejected = await refused(inspect());
        const [record] = await host.book.get(context, old.id);
        expect([rejected, record?.guest, record?.completed]).toStrictEqual([
            true,
            old.guest,
            completed,
        ]);
    });

    test('a different creation before or during removal is never forgotten', replacement);

    test('a restarted host must observe a full day and a missing clock defers', uncertain);

    test('malformed, partial and future claims cannot grant removal', claims);

    test('folded names cannot cross creation identities in either order', collisions);

    test('only an exact unchanged stopped throwaway is removed and forgotten', conflicts);

    test('canonical completion and independent elapsed time must both exceed a day', dates);

    test('the age starts after a slow creation with its claim identity intact', delayed);

    test('only a stopped throwaway with its original identity can offer its disk for review', async () => {
        // Given - a local guest with a matching Spwn record
        const { host, plant, state, removed } = proof();
        plant(old);

        // Then - running, unmanaged and replacement disks cannot be offered
        const dev = await host.leftover(context, 'dev');
        const other = await host.leftover(context, 'other');
        state.guests = [running];
        const live = await host.leftover(context, 'dev');
        state.guests = [stopped];
        plant({ ...old, guest: 'replacement' });
        const changed = await host.leftover(context, 'dev');
        expect(dev).toStrictEqual({ origin: 'base', disk: 40, creation: 'dev@20261201T040000Z' });
        expect([other, live, changed]).toStrictEqual([undefined, undefined, undefined]);
        expect(removed()).toStrictEqual([false, []]);
    });
});
