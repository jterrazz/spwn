import { thisMac } from '../../../../../extension/machine.ts';
import type { Block, Cell, Document } from '../../../../../extension/page.ts';
import { bind } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { listedFirst } from '../../../composition.ts';
import type { Ran } from '../../../contract/documents.ts';
import { list } from '../../../contract/machines.ts';
import { hostFailed } from '../../../contract/modes.ts';

const context = background();

// value: what This Mac answers to the two reads its place asks, as a Mac of 32 GB with a data volume of 994 GB, 412 of it
// not free, a part of which other volumes take.
const memorySaid = '34359738368\n16384\n100000\n2000\n300000\n1000\n';
const diskSaid =
    'Filesystem 1024-blocks Used Available Capacity Mounted on\n' +
    '/dev/disk3s5 1042284544 301989888 610271232 34% /System/Volumes/Data\n';

// value: the reads This Mac's place asks of it, each by its words: its memory and its data volume.
const memoryRead = [
    'sysctl',
    '-n',
    'hw.memsize',
    'hw.pagesize',
    'vm.page_free_count',
    'vm.page_speculative_count',
    'vm.page_pageable_external_count',
    'vm.page_purgeable_count',
];
const diskRead = ['df', '-Pk', '/System/Volumes/Data'];

const notRead: Cell = { kind: 'text', quiet: true, text: 'not read' };

// value: what a Mac of 32 GB answers to a run of its place's reads.
function answered(command: readonly string[]): Ran {
    return { exit: 0, output: command[0] === 'df' ? diskSaid : memorySaid };
}

// value: a place of the fleet never read by these tests.
async function elsewhere(_context: Context, _machine: string): Promise<Document> {
    return await Promise.reject(new Error('not this machine'));
}

// value: a fleet of dev, running, and lab, a stopped throwaway, listed beside This Mac on a Mac, or refusing to be
// listed; This Mac answers its reads as `answer` says, and every run on it is written down.
function laid(given: {
    readonly answer?: (command: readonly string[]) => Ran;
    readonly refused?: boolean;
    readonly unread?: string;
}): {
    readonly place: (machine: string) => Promise<Document>;
    readonly ran: string[][];
} {
    const ran: string[][] = [];
    const fleet = listedFirst(
        { mac: true },
        {
            calls: [
                bind(list, async () => {
                    if (given.refused === true) {
                        throw hostFailed.of('the hypervisor');
                    }
                    if (given.unread !== undefined) {
                        return await Promise.resolve({
                            machines: [
                                { id: 'dev', name: 'dev', note: given.unread, state: 'unread' },
                            ],
                        });
                    }
                    return await Promise.resolve({
                        machines: [
                            { id: 'dev', name: 'Dev Box', state: 'running' },
                            { ephemeral: true, id: 'lab', name: 'lab', state: 'stopped' },
                        ],
                    });
                }),
            ],
            names: async (_context: Context) => await Promise.resolve(['dev', 'lab']),
            place: elsewhere,
            run: async (_context: Context, machine: string, command: readonly string[]) => {
                ran.push([machine, ...command]);
                return await Promise.resolve((given.answer ?? answered)(command));
            },
        },
    );
    return { place: async (machine) => await fleet.place(context, machine), ran };
}

// value: the kinds of the blocks of a document and their titles, in their order: the structure the demo draws.
function shape(document: Document): string[] {
    return document.blocks.map((block) =>
        'title' in block && typeof block.title === 'string' && block.title !== ''
            ? `${block.kind}:${block.title}`
            : block.kind,
    );
}

function blockOf<Kind extends Block['kind']>(
    document: Document,
    kind: Kind,
): Extract<Block, { readonly kind: Kind }> | undefined {
    return document.blocks.find(
        (block): block is Extract<Block, { readonly kind: Kind }> => block.kind === kind,
    );
}

// value: the head of a place, one line per act: its call or page, label, weight, target and what it asks.
function headOf(document: Document): string[][] {
    return (document.actions ?? []).map((action) =>
        action.kind === 'call'
            ? [action.call, action.label, action.weight, action.target ?? '', action.asks.kind]
            : [action.page, action.label, action.weight, '', ''],
    );
}

// value: runs in the order of their words, so two lists of runs compare whatever order they were made in.
function byWords(one: readonly string[], other: readonly string[]): number {
    return one.join(' ').localeCompare(other.join(' '));
}

describe('home', () => {
    test('the place of This Mac opens on New machine and Open terminal, then its tiles, its machines, its facts, as the demo draws it', async () => {
        // Given - a Mac of 32 GB running dev and holding lab, stopped
        const fleet = laid({});

        // When - the place of This Mac is read
        const here = await fleet.place(thisMac);

        // Then - its head makes a machine and opens a terminal on it, no gesture of a machine's life; then its blocks
        expect(headOf(here)).toStrictEqual([
            ['machines.create', 'New machine', 'primary', '', 'name'],
            ['machines.ssh', 'Open terminal', 'plain', 'This Mac', 'none'],
        ]);
        expect(here.says).toBe('Apple silicon · the engine runs here');
        expect(shape(here)).toStrictEqual(['tiles', 'cards:Machines on This Mac', 'facts:Facts']);
    });

    test('the tiles of This Mac say it online, its machines and how many run, and the memory installed', async () => {
        // Given - a Mac of 32 GB running dev and holding lab, stopped
        const fleet = laid({});

        // When - the place of This Mac is read
        const here = await fleet.place(thisMac);

        // Then - three tiles, each with its line
        expect(
            blockOf(here, 'tiles')?.tiles.map((one) => [one.title, one.reads, one.line]),
        ).toStrictEqual([
            ['State', { figure: 'Online', kind: 'said', words: '' }, 'the engine runs here'],
            ['Machines', { amount: { unit: 'count', value: 2 }, kind: 'amount' }, '1 running'],
            ['Memory', { amount: { unit: 'GB', value: 32 }, kind: 'amount' }, 'installed'],
        ]);
    });

    test('a machine that cannot be read is a card that says why, still and never under way', async () => {
        // Given - a Mac whose machine dev is listed unread
        const fleet = laid({ unread: 'its tart is missing' });

        // When - the place of This Mac is read
        const machines = blockOf(await fleet.place(thisMac), 'cards');

        // Then - its card stays, plain, with the reason
        expect(machines?.cards.map((one) => [one.label, one.line, one.badge])).toStrictEqual([
            ['dev', 'dev · on This Mac · its tart is missing', { text: 'Unread', tone: 'plain' }],
        ]);
    });

    test('the machines This Mac runs are its cards, nested under it, each in its state and opening its place', async () => {
        // Given - a Mac running dev and holding lab, a stopped throwaway
        const fleet = laid({});

        // When - the place of This Mac is read
        const machines = blockOf(await fleet.place(thisMac), 'cards');

        // Then - one card per machine, in the order of the fleet, and the aside of the demo
        expect(machines?.aside).toStrictEqual({
            kind: 'text',
            quiet: true,
            text: 'click one to enter it',
        });
        expect(
            machines?.cards.map((one) => [
                one.label,
                one.line,
                one.badge,
                one.mark,
                one.nested,
                one.opens,
            ]),
        ).toStrictEqual([
            [
                'Dev Box',
                'dev · on This Mac',
                { text: 'Running', tone: 'ok' },
                'blue',
                true,
                'machine/dev',
            ],
            [
                'lab',
                'lab · on This Mac · a throwaway',
                { text: 'Stopped', tone: 'plain' },
                'purple',
                true,
                'machine/lab',
            ],
        ]);
    });

    test('the facts of This Mac are its chip, its memory, its data volume used of its size, and the machines that run', async () => {
        // Given - a Mac of 32 GB, 412 of 994 GB used, running dev
        const fleet = laid({});

        // When - the place of This Mac is read
        const here = await fleet.place(thisMac);

        // Then - four facts, as the demo says them
        expect(blockOf(here, 'facts')?.facts).toStrictEqual([
            { label: 'Chip', value: { kind: 'text', quiet: false, text: 'Apple silicon' } },
            { label: 'Memory', value: { amount: { unit: 'GB', value: 32 }, kind: 'amount' } },
            {
                label: 'Disk',
                value: { amount: { of: 994, unit: 'GB', value: 412 }, kind: 'amount' },
            },
            {
                label: 'Machines',
                value: {
                    amount: { things: 'running', unit: 'count', value: 1 },
                    kind: 'amount',
                },
            },
        ]);
    });

    test('the place of This Mac asks This Mac only the reads the footprint of a Mac pins, its memory and its data volume', async () => {
        // Given - a Mac that answers its reads
        const fleet = laid({});

        // When - the place of This Mac is read
        await fleet.place(thisMac);

        // Then - two runs on This Mac, each a read the footprint lists
        expect(fleet.ran.toSorted(byWords)).toStrictEqual(
            [
                [thisMac, ...diskRead],
                [thisMac, ...memoryRead],
            ].toSorted(byWords),
        );
    });

    test('a fact of This Mac its read did not give is said not read, never made up', async () => {
        // Given - a Mac whose memory read ends 1 though it printed, and whose disk read says nothing it can read
        const fleet = laid({
            answer: (command) =>
                command[0] === 'df'
                    ? { exit: 0, output: 'Filesystem\n' }
                    : { exit: 1, output: memorySaid },
        });

        // When - the place of This Mac is read
        const here = await fleet.place(thisMac);

        // Then - the Memory tile and the two facts say not read
        expect(blockOf(here, 'tiles')?.tiles[2]).toStrictEqual({
            line: 'not read',
            reads: { figure: '?', kind: 'said', words: '' },
            title: 'Memory',
        });
        expect(
            blockOf(here, 'facts')
                ?.facts.filter((one) => one.label === 'Memory' || one.label === 'Disk')
                .map((one) => one.value),
        ).toStrictEqual([notRead, notRead]);
    });

    test(
        'in a home whose machines could not be listed, the place of This Mac says the refusal in its own words, and never draws an empty fleet',
        unavailableFleet,
    );

    test('this Mac with no machine says how one is made, beside New machine', emptyFleet);
});

async function unavailableFleet(): Promise<void> {
    // Given - the host cannot read its list of guests
    const fleet = laid({ refused: true });

    const here = await fleet.place(thisMac);

    // Then - the page explains the failure and keeps the machine controls available
    expect(blockOf(here, 'tiles')?.tiles[1]).toStrictEqual({
        line: 'not read',
        reads: { figure: '?', kind: 'said', words: '' },
        title: 'Machines',
    });
    const machines = blockOf(here, 'cards');
    expect([machines?.cards, machines?.aside]).toStrictEqual([
        [],
        {
            kind: 'text',
            quiet: true,
            text: 'what runs the machines on this host did not answer as expected',
        },
    ]);
    expect(headOf(here).map(([call = '']) => call)).toStrictEqual([
        'machines.create',
        'machines.ssh',
    ]);
}

async function emptyFleet(): Promise<void> {
    // Given - a host with a confirmed empty inventory
    const empty = listedFirst(
        { mac: true },
        {
            calls: [bind(list, async () => await Promise.resolve({ machines: [] }))],
            names: async (_context: Context) => await Promise.resolve([]),
            place: elsewhere,
        },
    );

    const here = await empty.place(context, thisMac);

    const machines = blockOf(here, 'cards');

    // Then - the empty list explains how to create the first guest
    expect([machines?.cards, machines?.aside]).toStrictEqual([
        [],
        { kind: 'text', quiet: true, text: 'none yet · New machine makes one' },
    ]);
}
