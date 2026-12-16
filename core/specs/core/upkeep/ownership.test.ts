import { settled } from '@spwn/test/double';
import { background } from '../../../kernel/confirmation/context.ts';
import { fake } from '../../../machine/hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../machine/hypervisor/specs/__setup__/technology.adapter.ts';
import { own, reclaimable } from '../../../machine/image/composition.ts';
import { bookOn, pinned } from '../../../machine/image/specs/image/__setup__/images.ts';
import { written as image } from '../../../machine/image/internal/infrastructure/own/record.ts';
import { Host } from '../../../machine/machine/internal/infrastructure/own/host.ts';
import { written } from '../../../machine/machine/internal/infrastructure/own/record.ts';
import { fleet, released } from '../__setup__/machines.ts';

const context = background();
const id = 'macos';
const day = 86_400_001;
const made = '2026-12-01T04:00:00Z';
const completed = '2026-12-01T04:00:00.500Z';
const bench = { id, made, completed, image: 'base', name: id, system: 'linux', ephemeral: true };

async function setup(present = true) {
    const { shelf } = await fleet([]);
    const technology = new Technology(...(present ? [{ name: id, running: false }] : []));
    technology.registry(pinned, 'macos');
    const opened = fake(technology);
    let elapsed = 0;
    const advance = () => { elapsed += day; };
    const given = {
        builds: {}, recipes: undefined, shelf,
        clock: () => new Date(Date.parse(completed) + elapsed),
        open: async () => await Promise.resolve(opened),
        monotonic: () => elapsed,
    };
    const forgotten: string[] = [];
    const reopen = () => {
        const owner = new Host(given);
        owner.forget = { forget: async (_context, creation) => { forgotten.push(creation); } };
        return owner;
    };
    let host = reopen();
    await host.book.put(context, id, written(bench));
    const images = bookOn(shelf);
    const { claims } = reclaimable(given);
    const inspect = async () => {
        const [one] = await host.benches.inspect(context, claims);
        if (!one) { throw new Error('lost machine record'); }
        return one.eligible;
    };
    const remove = async () => {
        try {
            await host.benches.remove(context, bench, claims);
            return true;
        } catch { return false; }
    };
    const state = async () => {
        const [record] = await host.book.get(context, id);
        const [entry] = await images.get(context, id);
        const guests = await opened.guests(context);
        return [guests.map((one) => one.name), record?.made, entry?.name, forgotten];
    };
    const restart = () => { host = reopen(); };
    return { advance, inspect, state, images, opened, remove, restart, given, technology };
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
    expect([initial, first, later, await proof.inspect(), await proof.remove(), await proof.state()]).toStrictEqual(
        [false, false, false, false, false, [[id], made, undefined, []]]);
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
    expect([ready, absent, await proof.inspect(), await proof.remove(), await proof.state()]).toStrictEqual(
        [true, false, false, false, [[id], made, undefined, []]]);
}

async function fetched() {
    const proof = await setup();
    await proof.inspect();
    proof.advance();
    const ready = await proof.inspect();
    await proof.opened.delete(context, id);
    const update = own(proof.given).find((handler) => handler.meta().name === 'images.update');
    if (!update) { throw new Error('missing update'); }
    await update.invoke(context, '{"image":"macos"}');
    const before = await proof.state();
    const eligible = await proof.inspect();
    const deleted = await proof.remove();
    const intact = [[id], made, id, []];
    expect([ready, before, eligible, deleted, await proof.state()]).toStrictEqual([true, intact, false, false, intact]);
}

async function competing() {
    const decisions = [];
    for (const fetchedAt of ['', completed]) {
        const proof = await setup();
        await proof.inspect();
        proof.advance();
        const ready = await proof.inspect();
        await proof.images.put(context, id, image({name: id, fetched: fetchedAt, source: pinned}));
        const deleted = await proof.remove();
        decisions.push([ready, deleted, await proof.inspect(), await proof.state()]);
    }
    const kept = [true, false, false, [[id], made, id, []]];
    expect(decisions).toStrictEqual([kept, kept]);
}

afterEach(settled);
describe('ownership', () => {
    afterEach(released);
    test('a missing guest cannot confer its age on a new guest even across restart', missing);
    test('absence at final validation retires the observation', vanished);
    test('an interrupted deletion followed by images.update cannot delete the replacement image', fetched);
    test('an image claim between inspection and removal protects even an unfinished fetch', competing);
});
