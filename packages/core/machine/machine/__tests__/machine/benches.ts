import { background } from '../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../kernel/record/process.ts';
import { fake } from '../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Guest } from '../../../hypervisor/contract/hypervisor.ts';
import { Host } from '../../internal/infrastructure/own/host.ts';
import { store, written } from '../../internal/infrastructure/own/record.ts';

export const context = background();
export const empty = async () => await Promise.resolve(new Set<string>());
export const day = 86_400_000;
export const origin = Date.parse('2026-12-01T04:00:00.900Z');
export const made = '2026-12-01T04:00:00Z';
export const completed = new Date(origin).toISOString();
export const old = {
    id: 'dev',
    guest: 'original',
    name: 'Lab',
    image: 'base',
    system: 'linux',
    ephemeral: true,
    made,
    completed,
};
export const stopped = { name: 'dev', running: false, disk: 40 };

export function proof() {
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

export async function ready() {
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
