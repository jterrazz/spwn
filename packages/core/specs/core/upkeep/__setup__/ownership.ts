import { background } from '../../../../kernel/confirmation/context.ts';
import { fake } from '../../../../machine/hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../machine/hypervisor/__tests__/environment/technology.adapter.ts';
import { bookOn, pinned } from '../../../../machine/image/__tests__/image/images.ts';
import { reclaimable } from '../../../../machine/image/composition.ts';
import { Host } from '../../../../machine/machine/internal/infrastructure/own/host.ts';
import { written } from '../../../../machine/machine/internal/infrastructure/own/record.ts';
import { fleet } from '../../__setup__/machines.ts';

export const context = background();
export const id = 'macos';
const day = 86_400_001;
export const made = '2026-12-01T04:00:00Z';
export const completed = '2026-12-01T04:00:00.500Z';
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

function inspections(current: () => Host, claims: ReturnType<typeof reclaimable>['claims']) {
    const look = async () => {
        const [one] = await current().benches.inspect(context, claims);
        return one;
    };
    const inspect = async () => {
        const one = await look();
        if (!one) {
            throw new Error('lost machine record');
        }
        return one.eligible;
    };
    const night = async () => {
        const one = await look();
        return { gone: one?.gone, manual: one?.manual };
    };
    const another = async () => {
        const one = await look();
        return one?.other;
    };
    const remove = async () => {
        try {
            await current().benches.remove(context, bench, claims);
            return true;
        } catch {
            return false;
        }
    };
    return { another, inspect, look, night, remove };
}

export async function setup(present = true) {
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
        ...inspections(() => host, claims),
        list: async () => await host.machines(context),
        advance,
        state,
        images,
        opened,
        restart,
        given,
        manual,
        technology,
    };
}
