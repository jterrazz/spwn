import { thisMac } from '../../../../../extension/machine.ts';
import type { Document } from '../../../../../extension/page.ts';
import { ask, bind, Router } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { listedFirst, over } from '../../../composition.ts';
import { list, logs, read, watch } from '../../../contract/machines.ts';
import { noMachine } from '../../../contract/modes.ts';
import { Host } from '../__setup__/host.adapter.ts';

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
        'on a Mac, every machine machines.list lists is found by machines.show and machines.logs, This Mac by its name and its title (E2E-FIX-A #4)',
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
    const dev = { id: 'dev', name: 'Dev', state: 'stopped' } as const;
    const running = { ...dev, state: 'running' } as const;
    const host = new Host(dev);
    host.changes = [dev, running, running];
    const told: unknown[] = [];
    const result = await watchedFleet(
        host,
        async () => await Promise.resolve(['', false] as const),
        told,
    );
    expect([result, told]).toStrictEqual([
        undefined,
        [{ machines: [mac, dev] }, { machines: [mac, running] }],
    ]);
}

async function titleChanged(): Promise<void> {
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
    const result = await watchedFleet(
        host,
        async () => await Promise.resolve([title, true] as const),
        told,
    );
    expect([result, reads, told]).toStrictEqual([
        undefined,
        4,
        [{ machines: [{ ...mac, title: 'Mini' }] }, { machines: [{ ...mac, title: 'Studio' }] }],
    ]);
}

async function titleFailed(): Promise<void> {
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
    expect([result, continued, told]).toStrictEqual([
        'machine.host-failed',
        false,
        [{ machines: [mac] }],
    ]);
}

async function initialFailed(): Promise<void> {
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
    expect([result, subscribed, told]).toStrictEqual(['machine.host-failed', false, []]);
}

async function guestsFailed(): Promise<void> {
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
    expect([result, continued, told]).toStrictEqual([
        'machine.host-failed',
        false,
        [{ machines: [mac] }],
    ]);
}

async function listedMac(): Promise<void> {
    const fleet = laid(true);

    const listed = await ask(context, fleet.router, list, {});

    expect(listed.machines).toStrictEqual([
        { id: 'This Mac', kind: 'this-mac', name: 'This Mac', state: 'running' },
        { id: 'dev', name: 'Dev', state: 'stopped' },
    ]);
}

async function titledMac(): Promise<void> {
    const named = laid(true, 'qaf-mini');
    const unnamed = laid(true);

    const listed = await ask(context, named.router, list, {});
    const bare = await ask(context, unnamed.router, list, {});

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
    const fleet = laid(true, 'Mac Mini');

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
    const fleet = laid(true);

    const names = await fleet.listed(context);
    const here = await fleet.place(context, thisMac);
    const dev = await fleet.place(context, 'dev');

    expect([names, fleet.here]).toStrictEqual([['This Mac', 'dev'], ['This Mac']]);
    expect([calledBy(here), here.says]).toStrictEqual([
        ['machines.create', 'machines.ssh'],
        'Apple silicon · the engine runs here',
    ]);
    expect(dev).toBe(placed);
}

async function guestsOnly(): Promise<void> {
    const fleet = laid(false);

    const listed = await ask(context, fleet.router, list, {});
    const names = await fleet.listed(context);
    const shown = await ended(ask(context, fleet.router, read, { name: thisMac }));

    expect([listed.machines, names, fleet.here, shown]).toStrictEqual([
        [{ id: 'dev', name: 'Dev', state: 'stopped' }],
        ['dev'],
        [],
        'machine.no-machine',
    ]);
}
