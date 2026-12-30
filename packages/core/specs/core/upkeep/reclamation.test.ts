import { settled } from '@spwn/test/double';

import { compose } from '../../../engine/rules/composition.ts';
import { given as confirmed, named } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { fake } from '../../../machine/hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../machine/hypervisor/__tests__/environment/technology.adapter.ts';
import { bookOn, pinned } from '../../../machine/image/__tests__/image/images.ts';
import { own, reclaimable } from '../../../machine/image/composition.ts';
import { Host } from '../../../machine/machine/internal/infrastructure/own/host.ts';
import { fleet, released } from '../__setup__/machines.ts';

const context = background();
const id = 'macos';

async function setup() {
    const { shelf } = await fleet([]);
    const technology = new Technology();
    technology.registry(pinned, 'macos');
    const opened = fake(technology);
    const given = {
        builds: {},
        recipes: undefined,
        shelf,
        clock: () => new Date(2026, 11, 1),
        open: async () => await Promise.resolve(opened),
    };
    const update = own(given).find((one) => one.meta().name === 'images.update');
    if (!update) {
        throw new Error('missing update');
    }
    await update.invoke(context, '{"image":"macos"}');
    const state = async () => {
        const [entry] = await bookOn(shelf).get(context, id);
        const guests = await opened.guests(context);
        return [guests.map((one) => one.name), entry?.name];
    };
    const sunday = async (day: number) => {
        const reclaim = reclaimable(given);
        const rules = compose(shelf, {
            lines: async () => await Promise.resolve([]),
            keep: async () => undefined,
        });
        await rules.calls
            .find((one) => one.meta().name === 'rules.enable')
            ?.invoke(confirmed(context), '{"rule":"images"}');
        return await rules.actions
            .night(context, {
                at: new Date(2026, 11, day, 3),
                host: true,
                hour: async () => undefined,
                creation: async () => await Promise.resolve('this-mac'),
                differs: async () => false,
                security: async () => undefined,
                alone: () => () => undefined,
                machines: async () => await Promise.resolve([]),
                images: async () => await reclaim.candidates(context),
                free: async (image) => {
                    await reclaim.free(context, image);
                },
                remove: async () => undefined,
            })
            .then(() => '')
            .catch((error: unknown) => (error instanceof Error ? error.message : ''));
    };
    return { state, opened, sunday, given, technology };
}

async function interrupted() {
    // Given - a Sunday deletion can fail while removing the guest
    const { state, opened, sunday, given } = await setup();
    const observed: string[] = [];
    const erase = opened.delete.bind(opened);
    Object.assign(opened, {
        delete: async (...args: Parameters<typeof erase>) => {
            const [entry] = await bookOn(given.shelf).get(context, id);
            observed.push(entry?.foreign === true ? 'withdrawn' : 'permitted');
            await erase(...args);
            throw new Error('interrupted after guest removal');
        },
    });

    // When - run the failed cleanup and try again after the guest returns
    const failed = await sunday(6);
    Object.assign(opened, { delete: erase });
    const absent = await state();
    const gap = await sunday(13);
    await opened.fetch(context, id, pinned);
    const first = await sunday(20);
    const before = await state();
    const later = await sunday(27);
    const kept = [[id], id];

    // Then - the removal permission disappears before deletion and stays withdrawn after recovery
    expect(observed).toStrictEqual(['withdrawn']);
    expect([absent, before, await state()]).toStrictEqual([[[], id], kept, kept]);
    expect([failed, gap, first, later].every((message) => message.includes('manual'))).toBe(true);
}

async function replaced() {
    // Given - the original image is replaced between scheduled cleanups
    const { state, opened, sunday } = await setup();

    // When - fetch another guest with the same name and visit two Sundays
    await opened.delete(context, id);
    await opened.fetch(context, id, pinned);
    const first = await sunday(6);
    const before = await state();
    const later = await sunday(13);
    const kept = [[id], id];

    // Then - neither Sunday removes a guest it cannot identify
    expect([before, await state()]).toStrictEqual([kept, kept]);
    expect([first, later].every((message) => message.includes('manual'))).toBe(true);
}

async function lastCheck() {
    // Given - the last inspection can find a running, replaced or duplicate guest
    const results = [];
    for (const change of ['running', 'replaced', 'duplicate']) {
        const { state, opened, sunday, technology } = await setup();
        const erase = opened.delete.bind(opened);
        const list = opened.guests.bind(opened);
        Object.assign(opened, {
            delete: async (...args: Parameters<typeof erase>) => {
                if (change === 'running') {
                    await technology.boot(context, id, []);
                } else if (change === 'replaced') {
                    await erase(context, id);
                    await opened.fetch(context, id, pinned);
                } else {
                    Object.assign(opened, {
                        guests: async () => [
                            ...(await list(context)),
                            { name: 'MACOS', running: false, disk: 50 },
                        ],
                    });
                }
                await erase(...args);
            },
        });
        const message = await sunday(6);
        Object.assign(opened, { guests: list });
        const attempts = technology.asked().filter((ask) => ask === 'delete macos').length;
        results.push([message.includes('manual'), await state(), attempts]);
    }
    const kept = [true, [[id], id], 0];

    // Then - the guest stays and the only deletion was the deliberate replacement
    expect(results).toStrictEqual([kept, [true, [[id], id], 1], kept]);
}

async function manual() {
    // Given - a manual image deletion can stop after the guest is removed
    const { state, opened, sunday, given } = await setup();
    const book = bookOn(given.shelf);
    const erase = opened.delete.bind(opened);
    const observed: string[] = [];
    Object.assign(opened, {
        delete: async (...args: Parameters<typeof erase>) => {
            const [entry] = await book.get(context, id);
            observed.push(entry?.foreign === true ? 'withdrawn' : 'permitted');
            await erase(...args);
            throw new Error('interrupted');
        },
    });

    // When - interrupt deletion, fetch a replacement and run cleanup twice more
    const handler = own(given).find((one) => one.meta().name === 'images.delete');
    await handler
        ?.invoke(confirmed(named(context, id)), '{"image":"macos"}')
        .catch(() => undefined);
    Object.assign(opened, { delete: erase });
    const absent = await state();
    await sunday(6);
    await opened.fetch(context, id, pinned);
    await sunday(13);
    const immediate = await state();
    await sunday(20);
    const kept = [[id], id];

    // Then - later Sunday cleanups leave the replacement image intact
    expect([observed, absent, immediate, await state()]).toStrictEqual([
        ['withdrawn'],
        [[], id],
        kept,
        kept,
    ]);
}

async function missing() {
    // Given - an image can move away and return under its original name
    const { state, opened, sunday, given } = await setup();

    // When - run a Sunday cleanup at each name
    await opened.rename(context, id, 'away');
    const gap = await sunday(6);
    const [record] = await bookOn(given.shelf).get(context, id);
    await opened.rename(context, 'away', id);
    const later = await sunday(13);

    // Then - the gap permanently withdraws permission to remove it
    expect([
        record?.foreign,
        gap.includes('manual'),
        later.includes('manual'),
        await state(),
    ]).toStrictEqual([true, true, true, [[id], id]]);
}

async function benchChanged() {
    // Given - a throwaway bench is eligible after a full day
    const { opened, given } = await setup();
    let elapsed = 0;
    const host = new Host({
        ...given,
        clock: () => new Date(Date.UTC(2026, 11, 1) + elapsed),
        monotonic: () => elapsed,
    });
    const { claims } = reclaimable(given);
    await host.create(context, {
        name: 'dev',
        id: 'dev',
        image: id,
        mounts: [],
        ephemeral: true,
        network: 'nat',
        size: { cpus: 0, disk: 0, memory: 0 },
    });
    elapsed += 86_400_001;
    const [bench] = await host.benches.inspect(context, claims);
    if (bench?.eligible !== true) {
        throw new Error('expected eligible bench');
    }

    // When - replace the guest during the final delete and read the registry
    const erase = opened.delete.bind(opened);
    Object.assign(opened, {
        delete: async (...args: Parameters<typeof erase>) => {
            await erase(context, 'dev');
            await opened.fetch(context, 'dev', pinned);
            await erase(...args);
        },
    });
    const outcome = await host.benches
        .remove(context, bench, claims)
        .then(() => true)
        .catch(() => false);
    const [record] = await host.book.get(context, 'dev');
    const guests = await opened.guests(context);

    // Then - the replacement keeps its record and remains in the guest list
    expect([outcome, record?.made, guests.map((one) => one.name)]).toStrictEqual([
        false,
        bench.made,
        ['dev', id],
    ]);
}

async function concurrentFetch() {
    // Given - a listing can miss an image that is being fetched
    const { given, opened, state, sunday } = await setup();
    const handlers = own(given);
    const call = async (name: string) => {
        const handler = handlers.find((one) => one.meta().name === name);
        if (!handler) {
            throw new Error('missing image handler');
        }
        await handler.invoke(confirmed(named(context, id)), '{"image":"macos"}');
    };

    // When - delete the original and let the next fetch finish during a stale read
    await call('images.delete');
    const guests = opened.guests.bind(opened);
    Object.assign(opened, {
        guests: async () => {
            const absent = await guests(context);
            Object.assign(opened, { guests });
            await call('images.update');
            return absent;
        },
    });
    await call('images.show');
    const [entry] = await bookOn(given.shelf).get(context, id);
    const identity = await opened.identity?.(context, id);

    // Then - the new record still identifies the fetched image and remains eligible for normal cleanup
    expect([entry?.guest, await state(), await sunday(6), await state()]).toStrictEqual([
        identity,
        [[id], id],
        '',
        [[], undefined],
    ]);
}

async function positive() {
    // Given - a successful fetch left an unused stopped image
    const { state, sunday } = await setup();

    // Then - Sunday cleanup removes that image and clears its record
    expect([await state(), await sunday(6), await state()]).toStrictEqual([
        [[id], id],
        '',
        [[], undefined],
    ]);
}

afterEach(settled);
describe('reclamation', () => {
    afterEach(released);

    test('a stale absence seen by images.show cannot withdraw a concurrent fetch', concurrentFetch);

    test('a completed throwaway replaced inside deletion survives with its record', benchChanged);

    test('a guest changed at the last delete boundary stays', lastCheck);

    test('an interrupted manual deletion cannot expose a replacement to Sunday cleanup', manual);

    test('a missing guest loses permission even when returned to the same name', missing);

    test('a failed Sunday removal withdraws permission before the guest disappears', interrupted);

    test('a replacement between Sundays never inherits permission', replaced);

    test('an unused stopped image from a successful fetch is freed', positive);
});
