import type { Asked, Block, ListedPage, Navigation, PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Contribution, Space } from '../../../../application/gateway/engine.ts';
import { demoEngine } from '../demo.ts';
import type { StandIns } from '../stand-in.ts';
import type { Variant } from '../variant.ts';

function contribution(name: string, title: string): Contribution {
    return { checks: [], histories: [], name, outline: true, space: 'machine', title };
}

// value: three extensions as a program would list them: one that keeps the samples the demo draws and declares
// value: the check that found the expired sign-in, placed second; an outline it answers nothing for, placed first;
// value: and one that declares no page.
const LISTED: readonly Contribution[] = [
    {
        checks: ['expired'],
        histories: ['samples'],
        listed: { icon: 'database', order: 2 },
        name: 'measures',
        outline: false,
        space: 'machine',
        title: 'Measures',
    },
    { ...contribution('unknown', 'Unknown'), listed: { icon: 'sun', order: 1 } },
    contribution('pageless', 'Pageless'),
];

// value: what stands in for the two: a line on every machine for the first, a line on one Mac for the second.
const STOOD: StandIns = {
    measures: { onMachine: { says: '1 sign-in needs you' } },
    unknown: {
        onMac: { 'This Mac': { says: 'held by nothing', state: { text: 'Kept', tone: 'ok' } } },
    },
};

// value: the shell's ask of the notifications, for a proof that presses no Allow.
function unasked(): void {
    return undefined;
}

function answered(page: string, variant: Variant, asked: Asked = {}): PageRead {
    let heard: PageRead = { state: 'loading' };
    demoEngine(variant, LISTED, STOOD, { allow: unasked }).read(page, asked, (read) => {
        heard = read;
    });
    return heard;
}

function kinds(read: PageRead): string[] {
    return read.state === 'read' ? read.document.blocks.map((block) => block.kind) : [];
}

function first(read: PageRead, kind: string): Block | undefined {
    return read.state === 'read'
        ? read.document.blocks.find((known) => known.kind === kind)
        : undefined;
}

function rows(read: PageRead): number[] {
    return read.state === 'read'
        ? read.document.blocks.flatMap((block) =>
              block.kind === 'table' ? [block.rows.length] : [],
          )
        : [];
}

describe('demo', () => {
    test('the page that opens Machine is the one of the reference: two calls, a need, four tiles, the fleet', () => {
        // Given - the page that opens Machine, as drawn
        const read = answered('machine/overview', 'drawn');

        // Then - its head and its body are the reference's, its buttons calls of the command line
        expect(kinds(read)).toStrictEqual(['notice', 'tiles', 'table']);
        expect(read.state === 'read' ? read.document.says : '').toBe(
            '2 Macs · 3 machines · 1 thing needs you',
        );
        expect(
            read.state === 'read'
                ? read.document.actions?.map((action) => action.kind === 'call' && action.call)
                : [],
        ).toStrictEqual(['machines.create', 'devices.pair']);
    });

    test('the tree lists the pages the program contributes, by their order and under their icons, and writes none of its own', () => {
        // Given - the navigation of the demo handed three contributions, two with a page
        let heard: Navigation<Space> | undefined;
        demoEngine('drawn', LISTED, STOOD, { allow: unasked }).navigate((navigation) => {
            heard = navigation;
        });

        // Then - Machine lists its two pages by order, the second with its finding, not the pageless; OS has none
        expect(heard?.machine.at(-1)).toStrictEqual({
            entries: [
                { label: 'Unknown', mark: 'sun', nested: false, page: 'machine/unknown' },
                {
                    label: 'Measures',
                    mark: 'database',
                    nested: false,
                    note: { amount: { unit: 'count', value: 1 }, urgent: true },
                    page: 'machine/measures',
                },
            ],
            title: 'Extensions',
        });
        expect(heard?.os.map((group) => group.title)).toStrictEqual([
            undefined,
            'Work',
            'Knowledge',
        ]);
    });

    test('a page it writes nothing for is answered absent, whatever the variant', () => {
        // Given - an extension's page the demo writes nothing for, drawn and failed
        const [drawn, failed] = [
            answered('machine/unknown', 'drawn'),
            answered('machine/unknown', 'failed'),
        ];

        // Then - no sample stands in for a page that is not built
        expect(drawn).toStrictEqual({ state: 'absent' });
        expect(failed).toStrictEqual({ state: 'absent' });
    });

    test('each variant answers a page as an engine would, and writes no sentence of its state', () => {
        // Given - the page that opens Agent, in each variant
        const [loading, empty, failed] = [
            answered('agent/overview', 'loading'),
            answered('agent/overview', 'empty'),
            answered('agent/overview', 'failed'),
        ];

        // Then - not read yet; read, with no block; not answered in five seconds, the head it gave last kept
        expect(loading).toStrictEqual({ state: 'loading' });
        expect(kinds(empty)).toStrictEqual([]);
        expect(empty.state === 'read' ? empty.document.says : '').toBe(
            '6 agents · 3 teams · 2 sandboxes running',
        );
        expect(failed).toMatchObject({ after: 5, document: { blocks: [] }, state: 'unanswered' });
    });

    test('a span asked draws another series, and a scope asked keeps the rows of one machine', () => {
        // Given - the page that measures, as it opens, over another span, and over one machine
        const page = 'machine/measures';
        const [opened, hour, one] = [
            answered(page, 'drawn'),
            answered(page, 'drawn', { span: '1h' }),
            answered(page, 'drawn', { scope: 'linux-dev' }),
        ];

        // Then - the span says itself and moves the series; the scope keeps one machine and its one process
        expect(hour.state === 'read' ? hour.document.says : '').toBe(
            'This Mac and 2 running machines · last 1 h',
        );
        expect(hour).not.toStrictEqual(opened);
        expect(rows(opened)).toStrictEqual([5, 4]);
        expect(rows(one)).toStrictEqual([1, 1]);
        expect(one.state === 'read' ? one.document.scope?.picked : '').toBe('linux-dev');
    });

    test('a call is acknowledged a moment later, and refused in the variant that refuses', async () => {
        // Given - the same call made in an engine that acknowledges and in one that refuses
        const call = {
            arguments: {},
            call: 'machines.stop',
            confirmed: { kind: 'yes' },
            target: 'linux-dev',
        } as const;
        const [done, refused] = await Promise.all([
            demoEngine('drawn', LISTED, STOOD, { allow: unasked }).act(call),
            demoEngine('refusing', LISTED, STOOD, { allow: unasked }).act(call),
        ]);

        // Then - each names the call and what it was made on, and neither did anything
        expect(done).toStrictEqual({
            says: 'Acknowledged by the demo, and wired to nothing: machines.stop on linux-dev',
            state: 'done',
        });
        expect(refused).toStrictEqual({
            state: 'refused',
            why: 'The demo refuses every call in this variant: machines.stop on linux-dev',
        });
    });

    test('a name typed to confirm is held against the name of what the call is made on', async () => {
        // Given - a delete confirmed under another name, and one under the name of its machine
        const demo = demoEngine('drawn', LISTED, STOOD, { allow: unasked });
        const call = { arguments: {}, call: 'machines.delete', target: 'linux-dev' } as const;
        const [wrong, right] = await Promise.all([
            demo.act({ ...call, confirmed: { kind: 'name', name: 'macos-dev' } }),
            demo.act({ ...call, confirmed: { kind: 'name', name: 'linux-dev' } }),
        ]);

        // Then - the first is refused, naming what was typed, and the second is acknowledged
        expect(wrong).toStrictEqual({
            state: 'refused',
            why: 'The name typed, macos-dev, is not linux-dev: machines.delete was not made',
        });
        expect(right.state).toBe('done');
    });

    test('a Mac and a machine each have a tree of their own, its extensions the ones with a line on it', () => {
        // Given - the navigation of the demo handed two contributions, one of which has a page on a machine
        let heard: Navigation<Space> | undefined;
        demoEngine('drawn', LISTED, STOOD, { allow: unasked }).navigate((navigation) => {
            heard = navigation;
        });
        const place = heard?.places?.find((known) => known.entry.label === 'linux-dev');

        // Then - the machine says its state, leads back to Machine, and lists its own pages then that one extension
        expect(heard?.places?.map((known) => known.entry.label)).toStrictEqual([
            'This Mac',
            'linux-dev',
            'macos-dev',
            'Mac mini',
            'demo',
        ]);
        expect(place?.badge).toStrictEqual({ text: 'Running', tone: 'ok' });
        expect(place?.back.page).toBe('machine/overview');
        expect(
            place?.groups.map((group) => group.entries.map((entry) => entry.page)),
        ).toStrictEqual([
            [
                'machine/at:linux-dev',
                'machine/at:linux-dev/plugins',
                'machine/at:linux-dev/machinefile',
            ],
            ['machine/at:linux-dev/measures'],
        ]);
    });

    test('the home of a Mac shows its machines as cards, and the home of a machine its sections', () => {
        // Given - the first page of a Mac, of a machine, and a page under it that the demo does not write
        const [mac, machine, missing] = [
            answered('machine/at:This Mac', 'drawn'),
            answered('machine/at:linux-dev', 'drawn'),
            answered('machine/at:linux-dev/measures', 'drawn'),
        ];

        // Then - the Mac has no need and two machines; the machine says its last need, and deletes by its name
        expect(kinds(mac)).toStrictEqual(['tiles', 'cards', 'table', 'facts']);
        expect(kinds(machine)).toStrictEqual(['notice', 'tiles', 'table', 'cards', 'facts']);
        expect(
            machine.state === 'read'
                ? machine.document.actions?.map(
                      (action) => action.kind === 'call' && [action.call, action.asks.kind],
                  )
                : [],
        ).toStrictEqual([
            ['machines.ssh', 'none'],
            ['machines.stop', 'yes'],
            ['machines.delete', 'name'],
        ]);
        expect(missing).toStrictEqual({ state: 'absent' });
    });

    test('what stands in for a page is the card of a machine, a row of health of a Mac, and the line it is listed with', () => {
        // Given - the home of a Mac and of a machine, and the pages the demo lists
        const [mac, machine] = [
            answered('machine/at:This Mac', 'drawn'),
            answered('machine/at:linux-dev', 'drawn'),
        ];
        let listed: readonly ListedPage[] = [];
        demoEngine('drawn', LISTED, STOOD, { allow: unasked }).list((pages) => {
            listed = pages;
        });
        const health = first(mac, 'table');
        const cards = first(machine, 'cards');

        // Then - the Mac's health holds the row its stand-in reads, opening the page; the machine's card says its line
        expect(health?.kind === 'table' ? health.rows[1] : []).toStrictEqual([
            { kind: 'badge', text: 'Kept', tone: 'ok' },
            { kind: 'text', quiet: true, text: 'held by nothing' },
            {
                action: { kind: 'open', label: 'Open', page: 'machine/unknown', weight: 'plain' },
                kind: 'action',
            },
        ]);
        expect(
            cards?.kind === 'cards' ? cards.cards.map((card) => [card.label, card.line]) : [],
        ).toStrictEqual([['Measures', '1 sign-in needs you']]);
        expect(listed.filter((page) => page.page.endsWith('/unknown'))).toStrictEqual([
            {
                page: 'machine/at:This Mac/unknown',
                reading: { says: 'held by nothing', state: { text: 'Kept', tone: 'ok' } },
                title: 'Unknown',
            },
        ]);
    });

    test('the plugins of a machine are cut by the tab asked, and its Machinefile is the file of the Library', () => {
        // Given - the plugins of a machine under two tabs, and the Machinefile of another
        const [every, settings, file] = [
            answered('machine/at:linux-dev/plugins', 'drawn'),
            answered('machine/at:linux-dev/plugins', 'drawn', { tabs: 'settings' }),
            answered('machine/at:macos-dev/machinefile', 'drawn'),
        ];
        const split = file.state === 'read' ? file.document.blocks[0] : undefined;
        const written = split?.kind === 'split' ? split.main[1] : undefined;

        // Then - four plugins, one of them a setting; the file starts from the image of its Machinefile, quoted
        expect(rows(every)).toStrictEqual([4]);
        expect(rows(settings)).toStrictEqual([1]);
        expect(settings.state === 'read' ? settings.document.tabs?.picked : '').toBe('settings');
        expect(
            written?.kind === 'code' ? written.lines.map((line) => line.text) : [],
        ).toStrictEqual([
            'kind: machinefile',
            "image: '@spwn/macos-26'",
            'packs:',
            '  - web-development',
            'plugins:',
            '  - keyboard-and-dock',
            'resources: { cpus: 4, memory: 8G, disk: 64G }',
        ]);
    });

    test('the Library opens on its first file, a file by its own page, and what is sought cuts its tree', () => {
        // Given - the Library of Machine as it opens, on a shipped pack, and with a word sought
        const browsed = (page: string, asked: Asked = {}): string[] => {
            const read = answered(page, 'drawn', asked);
            const [block] = read.state === 'read' ? read.document.blocks : [];
            return block?.kind === 'browser'
                ? [block.beside.label, block.beside.says, String(block.rows.length)]
                : [];
        };

        // Then - a Machinefile of yours; a pack that is read only; and a tree unfolded on what holds the word
        expect(browsed('machine/library')).toStrictEqual([
            'web-workstation',
            'Machinefile · web-workstation · your folder',
            '18',
        ]);
        expect(browsed('machine/library/spwn/packs/agent-ready')).toStrictEqual([
            'agent-ready',
            'Plugin pack · @spwn/agent-ready · built in',
            '16',
        ]);
        expect(browsed('machine/library', { sought: 'git' })[2]).toBe('8');
        expect(answered('machine/library/spwn/packs/none', 'drawn')).toStrictEqual({
            state: 'absent',
        });
    });

    test('a copy to Yours answers with the page of the copy, which then says it was copied', async () => {
        // Given - the demo, the page of the copy before any call, then the copy made
        const demo = demoEngine('drawn', LISTED, STOOD, { allow: unasked });
        const page = 'machine/library/yours/packs/agent-ready';
        const noticed = (): string[] => {
            const heard: PageRead[] = [];
            demo.read(page, {}, (read) => {
                heard.push(read);
            });
            const [last] = heard;
            const [block] = last?.state === 'read' ? last.document.blocks : [];
            return block?.kind === 'browser'
                ? block.beside.blocks.flatMap((inner) =>
                      inner.kind === 'notice' ? [inner.title] : [],
                  )
                : [];
        };
        const before = noticed();
        const outcome = await demo.act({
            arguments: {},
            call: 'library.copy',
            confirmed: { kind: 'none' },
            target: '@spwn/agent-ready',
        });

        // Then - nothing was said before; the call opens the copy, and the copy says where it comes from
        expect(before).toStrictEqual([]);
        expect(outcome).toMatchObject({ opens: page, state: 'done' });
        expect(noticed()).toStrictEqual(['Copied from @spwn/agent-ready']);
    });

    test('the Guide is one page per step: the steps behind keep their tone, and a step that asks calls for its permission', () => {
        // Given - the third step of the Guide, and a step the Guide has not
        const read = answered('around/guide/local-network', 'drawn');
        const [walk] = read.state === 'read' ? read.document.blocks : [];
        const steps = walk?.kind === 'steps' ? walk : undefined;

        // Then - two steps are behind, the step says what is needed of it, and its first button asks macOS for it
        expect(steps?.steps.map((step) => [step.opens, step.current, step.tone])).toStrictEqual([
            ['around/guide', false, 'ok'],
            ['around/guide/notifications', false, undefined],
            ['around/guide/local-network', true, undefined],
            ['around/guide/this-mac', false, undefined],
            ['around/guide/name', false, undefined],
            ['around/guide/ready', false, undefined],
        ]);
        expect(steps?.on.needed).toBe('Step 3 of 6 · needed to reach your machines');
        expect(steps?.on.actions).toMatchObject([
            { kind: 'open', label: 'Next', page: 'around/guide/this-mac' },
            { call: 'permissions.ask', kind: 'call', label: 'Check', target: 'Local Network' },
            { kind: 'open', label: 'Skip', page: 'around/guide/this-mac' },
        ]);
        expect(answered('around/guide/moon', 'drawn')).toStrictEqual({ state: 'absent' });
    });
});
