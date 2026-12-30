import { thisMac } from '../../../../../extension/machine.ts';
import type { Document } from '../../../../../extension/page.ts';
import { ask, bind, Router } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { listedFirst, over } from '../../../composition.ts';
import { list, logs, read, watch } from '../../../contract/machines.ts';
import { noMachine } from '../../../contract/modes.ts';

const context = background();

// value: the page of a machine of the fleet, as its place would fold it.
const placed: Document = { actions: [], blocks: [], says: 'dev · stopped' };

// value: the machines listed over a fleet that holds `dev` alone, which it shows and logs and refuses any other name
// as the fleet does, on a Mac or not.
function laid(
    mac: boolean,
    name?: string,
): {
    readonly here: readonly string[];
    readonly listed: (context: Context) => Promise<readonly string[]>;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly place: (context: Context, machine: string) => Promise<Document>;
    readonly router: Router;
} {
    const named = async (): Promise<readonly [string, boolean]> =>
        await Promise.resolve([name ?? '', name !== undefined] as const);
    const fleet = listedFirst(
        { mac, named },
        {
            calls: [
                bind(
                    list,
                    async () =>
                        await Promise.resolve({
                            machines: [{ id: 'dev', name: 'Dev', state: 'stopped' }],
                        }),
                ),
                bind(read, async (_context, input) => {
                    if (input.name !== 'dev') {
                        throw noMachine.of(input.name);
                    }
                    return await Promise.resolve({
                        id: 'dev',
                        name: 'Dev',
                        pages: [],
                        state: 'stopped',
                    });
                }),
                bind(logs, async (_context, input) => {
                    if (input.machine !== 'dev') {
                        throw noMachine.of(input.machine);
                    }
                    return await Promise.resolve({ id: 'dev', lines: ['booted'], name: 'Dev' });
                }),
            ],
            names: async () => await Promise.resolve(['dev']),
            place: async () => await Promise.resolve(placed),
        },
    );
    const router = new Router();
    router.list(...fleet.calls);
    return { ...fleet, router };
}

// value: what a promise ended with: its value, or the code it was refused with.
async function ended(asked: Promise<unknown>): Promise<unknown> {
    try {
        return await asked;
    } catch (error) {
        return held(error)?.mode.code ?? String(error);
    }
}

// value: the calls the head of a place makes: on This Mac, a machine made and a terminal, never a gesture of its life.
function calledBy(document: Document): string[] {
    return (document.actions ?? []).map((action) =>
        action.kind === 'call' ? action.call : action.page,
    );
}

describe('listed', () => {
    test(
        'on a Mac, machines.list answers This Mac first, of the kind this-mac, then the machines of the fleet (R4)',
        listedMac,
    );

    test(
        'on a Mac named by its first run, machines.list says that name as This Mac title, This Mac kept as its name and kind (F3)',
        titledMac,
    );

    test(
        'on a Mac, every machine machines.list lists is found by machines.show and machines.logs, This Mac by its name and its title',
        shownAndLogged,
    );

    test(
        'on a Mac, the tree names This Mac first, and its place offers no gesture of a machine life (R4)',
        localTree,
    );

    test('off a Mac, the fleet is handed as it is: no This Mac, no refusal added', guestsOnly);

    test('a watch tells a changed guest with This Mac first', guestChanged);

    test('a watch reads once per tick and tells a changed title even without guests', titleChanged);

    test('a failed first read refuses the watch before subscribing', initialFailed);

    test('a failed guest read ends the watch at that tick', guestsFailed);

    test('a failed title read refuses the watch before the host continues', titleFailed);
});

async function watchedFleet(
    host: Host,
    named: () => Promise<readonly [string, boolean]>,
    told: unknown[],
): Promise<unknown> {
    const fleet = listedFirst(
        { mac: true, named },
        {
            ...over(host, []),
            place: async () => await Promise.resolve(placed),
        },
    );
    const watching = fleet.calls.find((one) => one.meta().name === watch.name);
    if (watching === undefined) {
        throw new Error('missing machines.watch');
    }
    return await ended(
        watching.invoke(context, '{}', (document) => {
            told.push(document);
        }),
    );
}

const mac = { id: thisMac, kind: 'this-mac', name: thisMac, state: 'running' };

async function guestChanged(): Promise<void> {
    // Given - the same running state arrives twice after a stopped guest
    const dev = { id: 'dev', name: 'Dev', state: 'stopped' } as const;
    const running = { ...dev, state: 'running' } as const;
    const host = new Host(dev);
    host.changes = [dev, running, running];
    const told: unknown[] = [];

    // When - subscribe to the changing fleet
    const result = await watchedFleet(
        host,
        async () => await Promise.resolve(['', false] as const),
        told,
    );

    // Then - the watch reports the transition once and keeps This Mac first
    expect([result, told]).toStrictEqual([
        undefined,
        [{ machines: [mac, dev] }, { machines: [mac, running] }],
    ]);
}

async function titleChanged(): Promise<void> {
    // Given - a host without guests changes its display name
    const host = new Host();
    let reads = 0;
    let title = 'Mini';
    host.machines = async () => {
        reads += 1;
        return await Promise.resolve([]);
    };
    host.watch = async (_context, tick) => {
        await tick();
        title = 'Studio';
        await tick();
        await tick();
    };
    const told: unknown[] = [];

    // When - subscribe before the title changes
    const result = await watchedFleet(
        host,
        async () => await Promise.resolve([title, true] as const),
        told,
    );

    // Then - each tick reads once and the watch publishes the new title
    expect([result, reads, told]).toStrictEqual([
        undefined,
        4,
        [{ machines: [{ ...mac, title: 'Mini' }] }, { machines: [{ ...mac, title: 'Studio' }] }],
    ]);
}

async function titleFailed(): Promise<void> {
    // Given - the host title becomes unavailable after the first list
    const host = new Host();
    let reads = 0;
    let continued = false;
    host.watch = async (_context, tick) => {
        await tick();
        continued = true;
    };
    const told: unknown[] = [];
    const result = await watchedFleet(
        host,
        async () => {
            reads += 1;
            if (reads > 1) {
                throw new Error('title unavailable');
            }
            return await Promise.resolve(['', false] as const);
        },
        told,
    );

    // Then - the watch reports the failure and stops after the last complete list
    expect([result, continued, told]).toStrictEqual([
        'machine.host-failed',
        false,
        [{ machines: [mac] }],
    ]);
}

async function initialFailed(): Promise<void> {
    // Given - the initial host title cannot be read
    const host = new Host();
    let subscribed = false;
    host.watch = async () => {
        subscribed = true;
        await Promise.resolve();
    };
    const told: unknown[] = [];
    const result = await watchedFleet(
        host,
        async () => await Promise.reject(new Error('title unavailable')),
        told,
    );

    // Then - the watch reports machine.host-failed before subscribing or sending any list
    expect([result, subscribed, told]).toStrictEqual(['machine.host-failed', false, []]);
}

async function guestsFailed(): Promise<void> {
    // Given - the first list is available but the next guest read fails
    const host = new Host();
    let continued = false;
    host.watch = async (_context, tick) => {
        host.machines = async () => await Promise.reject(new Error('guests unavailable'));
        await tick();
        continued = true;
    };
    const told: unknown[] = [];
    const result = await watchedFleet(
        host,
        async () => await Promise.resolve(['', false] as const),
        told,
    );

    // Then - the existing list stands and the watch stops on the failed tick
    expect([result, continued, told]).toStrictEqual([
        'machine.host-failed',
        false,
        [{ machines: [mac] }],
    ]);
}

async function listedMac(): Promise<void> {
    // Given - a local Mac and a guest named dev
    const fleet = laid(true);

    const listed = await ask(context, fleet.router, list, {});

    // Then - the list starts with This Mac and retains the guest as a separate entry
    expect(listed.machines).toStrictEqual([
        { id: 'This Mac', kind: 'this-mac', name: 'This Mac', state: 'running' },
        { id: 'dev', name: 'Dev', state: 'stopped' },
    ]);
}

async function titledMac(): Promise<void> {
    // Given - a named Mac and another where setup supplied no name
    const named = laid(true, 'qaf-mini');
    const unnamed = laid(true);

    const listed = await ask(context, named.router, list, {});
    const bare = await ask(context, unnamed.router, list, {});

    // Then - the title changes while the machine identity stays local on both
    expect([listed.machines[0], bare.machines[0]]).toStrictEqual([
        {
            id: 'This Mac',
            kind: 'this-mac',
            name: 'This Mac',
            state: 'running',
            title: 'qaf-mini',
        },
        { id: 'This Mac', kind: 'this-mac', name: 'This Mac', state: 'running' },
    ]);
}

async function shownAndLogged(): Promise<void> {
    // Given - a fleet whose host is named Mac Mini
    const fleet = laid(true, 'Mac Mini');

    // When - request details and logs for the listed machines
    const received = await Promise.all([
        ended(ask(context, fleet.router, read, { name: thisMac })),
        ended(ask(context, fleet.router, read, { name: 'Mac Mini' })),
        ended(ask(context, fleet.router, logs, { lines: '', machine: thisMac })),
        ended(ask(context, fleet.router, logs, { lines: '', machine: 'Mac Mini' })),
        ended(ask(context, fleet.router, read, { name: 'dev' })),
        ended(ask(context, fleet.router, logs, { lines: '', machine: 'dev' })),
        ended(ask(context, fleet.router, read, { name: 'nope' })),
    ]);

    const shown = { id: thisMac, name: thisMac, pages: [], state: 'running' };
    const logged = { id: thisMac, lines: [], name: thisMac };

    // Then - both host spellings and the guest resolve to their own details and logs
    expect(received).toStrictEqual([
        shown,
        shown,
        logged,
        logged,
        { id: 'dev', name: 'Dev', pages: [], state: 'stopped' },
        { id: 'dev', lines: ['booted'], name: 'Dev' },
        'machine.no-machine',
    ]);
}

async function localTree(): Promise<void> {
    // Given - a Mac with one guest
    const fleet = laid(true);

    // When - read navigation and open each machine
    const names = await fleet.listed(context);
    const here = await fleet.place(context, thisMac);
    const dev = await fleet.place(context, 'dev');

    // Then - the host comes first and only the guest has guest lifecycle actions
    expect([names, fleet.here]).toStrictEqual([['This Mac', 'dev'], ['This Mac']]);
    expect([calledBy(here), here.says]).toStrictEqual([
        ['machines.create', 'machines.ssh'],
        'Apple silicon · the engine runs here',
    ]);
    expect(dev).toBe(placed);
}

async function guestsOnly(): Promise<void> {
    // Given - a fleet on a host outside macOS
    const fleet = laid(false);

    // When - list the guests and look up This Mac
    const listed = await ask(context, fleet.router, list, {});
    const names = await fleet.listed(context);
    const shown = await ended(ask(context, fleet.router, read, { name: thisMac }));

    // Then - the list contains guests alone and the host name follows the ordinary lookup rules
    expect([listed.machines, names, fleet.here, shown]).toStrictEqual([
        [{ id: 'dev', name: 'Dev', state: 'stopped' }],
        ['dev'],
        [],
        'machine.no-machine',
    ]);
}
