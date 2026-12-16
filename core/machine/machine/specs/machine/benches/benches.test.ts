import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { Host } from '../../../internal/infrastructure/own/host.ts';
import { inventory, store, written } from '../../../internal/infrastructure/own/record.ts';

const context = background();
const day = 86_400_000;
const origin = Date.parse('2026-12-01T04:00:00.900Z');
const made = '2026-12-01T04:00:00Z';
const completed = new Date(origin).toISOString();
const old = { id: 'dev', name: 'Lab', image: 'base', system: 'linux', ephemeral: true, made, completed };
const stopped = { name: 'dev', running: false, disk: 40 };
const running = { ...stopped, running: true };
const held = { ...old, id: 'keep', name: '  DeV ', ephemeral: false };

function proof() {
    const shelf = inProcess();
    const seen: string[] = [];
    const clock = { wall: origin, elapsed: 0 };
    const state: { guests: readonly Guest[] } = { guests: [stopped] };
    const technology = new Technology(stopped);
    const opened = fake(technology);
    const host = new Host({
        shelf,
        clock: () => new Date(clock.wall),
        monotonic: () => clock.elapsed,
        open: async () => await Promise.resolve(opened),
    });
    Object.assign(opened, { guests: async () => await Promise.resolve(state.guests) });
    host.forget = { forget: async (_context, creation) => { seen.push(creation); } };
    const plant = (one: typeof old) => shelf.plant(store.name, one.id, written(one));
    const advance = (ms: number) => {
        clock.wall += ms;
        clock.elapsed += ms;
    };
    const inspect = async () => await host.benches.inspect(context);
    const removed = () => [technology.asked().includes('delete dev'), seen];
    return { shelf, state, host, clock, advance, plant, inspect, removed };
}

async function ready() {
    const given = proof();
    given.plant(old);
    await given.inspect();
    given.advance(day + 1);
    const [row] = await given.inspect();
    if (row === undefined) { throw new Error('missing bench'); }
    return { ...given, remove: async () => await given.host.benches.remove(context, row) };
}

async function collisions() {
    for (const pair of [[held, old], [old, held]]) {
        const { plant, shelf, remove, removed } = await ready();
        for (const row of pair) { plant(row); }
        await expect(inventory(shelf, context)).rejects.toThrow();
        await expect(remove()).rejects.toThrow();
        expect(removed()).toStrictEqual([false, []]);
    }
}

async function conflicts() {
    for (const guests of [[running, stopped], [stopped, running], [stopped, stopped], [running], [], [{ ...stopped, name: 'DEV' }]]) {
        const { state, remove, removed } = await ready();
        state.guests = guests;
        await expect(remove()).rejects.toThrow();
        expect(removed()).toStrictEqual([false, []]);
    }
    for (const change of [{ ephemeral: false }, { made: '2026-11-30T00:00:00Z' }, { completed: '2026-12-01T04:00:00.901Z' }, { system: 'unread' }]) {
        const { plant, remove, removed } = await ready();
        plant({ ...old, ...change });
        await expect(remove()).rejects.toThrow();
        expect(removed()).toStrictEqual([false, []]);
    }
    const { remove, removed } = await ready();
    await remove();
    expect(removed()).toStrictEqual([true, ['dev@20261201T040000Z']]);
}

async function dates() {
    for (const date of ['broken', '2026-12-01', '2026-11-31T04:00:00.000Z', '2026-12-01T04:00:00Z', '2027-01-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z', '']) {
        const { plant, advance, inspect } = proof();
        plant({ ...old, completed: date });
        await inspect();
        advance(day + 10);
        expect((await inspect())[0]?.eligible).toBe(false);
    }
    const { plant, clock, advance, inspect } = proof();
    plant(old);
    await inspect();
    clock.wall += day * 8;
    expect((await inspect())[0]?.eligible).toBe(false);
    clock.wall = origin;
    advance(day - 1);
    expect((await inspect())[0]?.eligible).toBe(false);
    advance(1);
    expect((await inspect())[0]?.eligible).toBe(false);
    advance(1);
    expect((await inspect())[0]?.eligible).toBe(true);
}

async function delayed() {
    const shelf = inProcess();
    const technology = new Technology({ name: 'base', disk: 40 });
    let time = 0;
    const host = new Host({
        shelf, clock: () => new Date(origin + time), monotonic: () => time,
        pressure: async () => { time += day + 500; return ''; },
        open: async () => await Promise.resolve(fake(technology)),
    });
    await host.create(context, { name: 'dev', id: 'dev', image: 'base', mounts: [], ephemeral: true, network: 'nat', size: { cpus: 0, disk: 40, memory: 0 } });
    const [one] = await host.book.get(context, 'dev');
    expect([one?.made, one?.completed]).toStrictEqual([made, new Date(origin + time).toISOString()]);
    expect((await host.benches.inspect(context))[0]?.eligible).toBe(false);
    time += day + 1;
    expect((await host.benches.inspect(context))[0]?.eligible).toBe(true);
}

describe('benches', () => {
    test('folded names cannot cross creation identities in either order', collisions);
    test('only an exact unchanged stopped throwaway is removed and forgotten', conflicts);
    test('canonical completion and independent elapsed time must both exceed a day', dates);
    test('the age starts after a slow creation with its claim identity intact', delayed);
});
