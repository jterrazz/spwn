import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Files } from '../../../../../engine/system/contract/files.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Document } from '../../../../../extension/page.ts';
import { ask, bind, Router } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { listedFirst, marker } from '../../../composition.ts';
import type { Home } from '../../../composition.ts';
import { list } from '../../../contract/machines.ts';
import { cleaned, fresh } from '../__setup__/copying.ts';

const context = background();

// value: the page of a machine of the fleet, as its place would fold it.
const placed: Document = { actions: [], blocks: [], says: 'dev · stopped' };

// value: the machines listed over a fleet that holds `dev` alone, on a Mac or not, in a home marked or not.
async function laid(
    mac: boolean,
    marked: boolean,
    name?: string,
): Promise<{
    readonly here: readonly string[];
    readonly listed: (context: Context) => Promise<readonly string[]>;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly place: (context: Context, machine: string) => Promise<Document>;
    readonly router: Router;
}> {
    const [files, path]: readonly [Files, string] = await fresh();
    if (marked) {
        mkdirSync(join(path, '.config/spwn-next'), { recursive: true });
        writeFileSync(join(path, marker), '', { mode: 0o600 });
    }
    const home = async (): Promise<Home> => await Promise.resolve({ account: path, files, path });
    const named = async (): Promise<readonly [string, boolean]> =>
        await Promise.resolve([name ?? '', name !== undefined] as const);
    const fleet = listedFirst({ mac, named }, home, {
        calls: [
            bind(
                list,
                async () =>
                    await Promise.resolve({
                        machines: [{ id: 'dev', name: 'Dev', state: 'stopped' }],
                    }),
            ),
        ],
        names: async () => await Promise.resolve(marked ? ['dev'] : []),
        place: async () => await Promise.resolve(placed),
    });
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

afterAll(cleaned);

describe('listed', () => {
    test('on a Mac, machines.list answers This Mac first, of the kind this-mac, then the machines of the fleet (R4)', async () => {
        // Given - a marked home on a Mac, beside a fleet that holds dev
        const fleet = await laid(true, true);

        // When - the machines are listed, as the command line and the window list them
        const listed = await ask(context, fleet.router, list, {});

        // Then - This Mac first, running, its kind said; dev as the fleet answered it
        expect(listed.machines).toStrictEqual([
            { id: 'This Mac', kind: 'this-mac', name: 'This Mac', state: 'running' },
            { id: 'dev', name: 'Dev', state: 'stopped' },
        ]);
    });

    test('on a Mac named by its first run, machines.list says that name as This Mac title, This Mac kept as its name and kind (F3)', async () => {
        // Given - a marked home on a Mac its first run named qaf-mini, and one not named yet
        const named = await laid(true, true, 'qaf-mini');
        const unnamed = await laid(true, true);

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

    test('on a Mac, the tree names This Mac first, and its place offers no gesture of a machine life (R4)', async () => {
        // Given - a marked home on a Mac, beside a fleet that holds dev
        const fleet = await laid(true, true);

        // When - the names the tree lists are read, then the place of This Mac and of dev
        const names = await fleet.listed(context);
        const here = await fleet.place(context, thisMac);
        const dev = await fleet.place(context, 'dev');

        // Then - This Mac then dev; This Mac's place has no Start, Stop nor Delete; dev's is the fleet's own
        expect(names).toStrictEqual(['This Mac', 'dev']);
        expect([calledBy(here), here.says]).toStrictEqual([
            ['machines.create', 'machines.ssh'],
            'Apple silicon · the engine runs here',
        ]);
        expect(dev).toBe(placed);
    });

    test('on a Mac whose home holds no marker, the tree refuses machine.unmarked, never an empty fleet, and every other reader of the names still meets none (R7)', async () => {
        // Given - a home with no marker, on a Mac
        const fleet = await laid(true, false);

        // When - the names the tree lists are read, and the names every other reader meets
        const said = await ended(fleet.listed(context));
        const others = await fleet.names(context);

        // Then - the refusal that names the marker; the others meet no machine, as before
        expect([said, others]).toStrictEqual(['machine.unmarked', []]);
    });

    test('on a Mac, This Mac is always there for the tree, marked or not, and its place still offers no gesture (R4)', async () => {
        // Given - a home with no marker on a Mac, a marked one, and one off a Mac
        const unmarked = await laid(true, false);
        const marked = await laid(true, true);
        const off = await laid(false, false);

        // When - the machines always there are read, and the place of This Mac in the home with no marker
        const here = await unmarked.place(context, thisMac);

        // Then - This Mac on a Mac, marked or not, none off a Mac; its place is This Mac's own
        expect([unmarked.here, marked.here, off.here]).toStrictEqual([
            ['This Mac'],
            ['This Mac'],
            [],
        ]);
        expect([calledBy(here), here.says]).toStrictEqual([
            ['machines.create', 'machines.ssh'],
            'Apple silicon · the engine runs here',
        ]);
    });

    test('off a Mac, the fleet is handed as it is: no This Mac, no refusal added', async () => {
        // Given - a home with no marker, off a Mac
        const fleet = await laid(false, false);

        // When - the machines are listed, and the names the tree lists are read
        const listed = await ask(context, fleet.router, list, {});
        const names = await fleet.listed(context);

        // Then - the fleet's answer alone, and the names as every reader meets them
        expect([listed.machines, names]).toStrictEqual([
            [{ id: 'dev', name: 'Dev', state: 'stopped' }],
            [],
        ]);
    });
});
