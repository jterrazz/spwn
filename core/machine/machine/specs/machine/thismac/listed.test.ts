import { thisMac } from '../../../../../extension/machine.ts';
import type { Document } from '../../../../../extension/page.ts';
import { ask, bind, bindWatch, Router } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { listedFirst } from '../../../composition.ts';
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
    test('on a Mac, machines.list answers This Mac first, of the kind this-mac, then the machines of the fleet (R4)', async () => {
        // Given - a Mac, beside a fleet that holds dev
        const fleet = laid(true);

        // When - the machines are listed, as the command line and the window list them
        const listed = await ask(context, fleet.router, list, {});

        // Then - This Mac first, running, its kind said; dev as the fleet answered it
        expect(listed.machines).toStrictEqual([
            { id: 'This Mac', kind: 'this-mac', name: 'This Mac', state: 'running' },
            { id: 'dev', name: 'Dev', state: 'stopped' },
        ]);
    });

    test('on a Mac named by its first run, machines.list says that name as This Mac title, This Mac kept as its name and kind (F3)', async () => {
        // Given - a Mac its first run named qaf-mini, and one not named yet
        const named = laid(true, 'qaf-mini');
        const unnamed = laid(true);

        // When - the machines are listed in each
        const listed = await ask(context, named.router, list, {});
        const bare = await ask(context, unnamed.router, list, {});

        // Then - the named one carries the name the owner gave as its title; the other none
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
    });

    test('on a Mac, every machine machines.list lists is found by machines.show and machines.logs, This Mac by its name and its title (E2E-FIX-A #4)', async () => {
        // Given - a Mac its first run named Mac Mini, beside a fleet that holds dev
        const fleet = laid(true, 'Mac Mini');

        // When - This Mac is shown and logged by its name and its title, dev by its name, and a name nobody has
        const received = await Promise.all([
            ended(ask(context, fleet.router, read, { name: thisMac })),
            ended(ask(context, fleet.router, read, { name: 'Mac Mini' })),
            ended(ask(context, fleet.router, logs, { lines: '', machine: thisMac })),
            ended(ask(context, fleet.router, logs, { lines: '', machine: 'Mac Mini' })),
            ended(ask(context, fleet.router, read, { name: 'dev' })),
            ended(ask(context, fleet.router, logs, { lines: '', machine: 'dev' })),
            ended(ask(context, fleet.router, read, { name: 'nope' })),
        ]);

        // Then - This Mac is found both ways, running with no page and no console; dev is the fleet's; nope is none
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
    });

    test('on a Mac, the tree names This Mac first, and its place offers no gesture of a machine life (R4)', async () => {
        // Given - a Mac, beside a fleet that holds dev
        const fleet = laid(true);

        // When - the names the tree lists are read, then the place of This Mac and of dev
        const names = await fleet.listed(context);
        const here = await fleet.place(context, thisMac);
        const dev = await fleet.place(context, 'dev');

        // Then - This Mac then dev; This Mac's place has no Start, Stop nor Delete; dev's is the fleet's own
        expect([names, fleet.here]).toStrictEqual([['This Mac', 'dev'], ['This Mac']]);
        expect([calledBy(here), here.says]).toStrictEqual([
            ['machines.create', 'machines.ssh'],
            'Apple silicon · the engine runs here',
        ]);
        expect(dev).toBe(placed);
    });

    test('off a Mac, the fleet is handed as it is: no This Mac, no refusal added', async () => {
        // Given - a fleet off a Mac
        const fleet = laid(false);

        // When - the machines are listed, the names the tree lists are read, and This Mac is shown
        const listed = await ask(context, fleet.router, list, {});
        const names = await fleet.listed(context);
        const shown = await ended(ask(context, fleet.router, read, { name: thisMac }));

        // Then - the fleet's answer alone, the names as every reader meets them, and no This Mac
        expect([listed.machines, names, fleet.here, shown]).toStrictEqual([
            [{ id: 'dev', name: 'Dev', state: 'stopped' }],
            ['dev'],
            [],
            'machine.no-machine',
        ]);
    });

    // invariant: a watch on a Mac tells This Mac first, as machines.list does, and tells the fleet again only when it
    // changed: a host that ticks with nothing changed tells nothing (E2E-FIX-A #22).
    test('on a Mac, machines.watch tells This Mac first, and again only when the fleet changed (E2E-FIX-A #22)', async () => {
        // Given - a fleet whose host ticks four times, its one machine stopped, then started at the third tick
        let state = 'stopped';
        const fleet = listedFirst(
            { mac: true },
            {
                calls: [
                    bind(
                        list,
                        async () =>
                            await Promise.resolve({
                                machines: [{ id: 'dev', name: 'Dev', state }],
                            }),
                    ),
                    bindWatch(watch, async (_context, _input, each) => {
                        for (const tick of [0, 1, 2, 3]) {
                            state = tick < 2 ? 'stopped' : 'running';
                            each(
                                await Promise.resolve({
                                    machines: [{ id: 'dev', name: 'Dev', state }],
                                }),
                            );
                        }
                    }),
                ],
                names: async () => await Promise.resolve(['dev']),
                place: async () => await Promise.resolve(placed),
            },
        );
        const router = new Router();
        router.list(...fleet.calls);
        const told: unknown[] = [];

        // When - the watch is asked
        const watching = router.handlers.find((one) => one.meta().name === watch.name);
        await watching?.invoke(context, '{}', (document) => {
            told.push(document);
        });

        // Then - twice: This Mac then dev stopped, This Mac then dev running
        expect(told).toStrictEqual([
            {
                machines: [
                    { id: thisMac, kind: 'this-mac', name: thisMac, state: 'running' },
                    { id: 'dev', name: 'Dev', state: 'stopped' },
                ],
            },
            {
                machines: [
                    { id: thisMac, kind: 'this-mac', name: thisMac, state: 'running' },
                    { id: 'dev', name: 'Dev', state: 'running' },
                ],
            },
        ]);
    });
});
