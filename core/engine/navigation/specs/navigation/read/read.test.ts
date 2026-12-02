import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { document } from '../../../../../kernel/page/page.ts';
import type { Document } from '../../../../../kernel/page/page.ts';
import { compose } from '../../../composition.ts';
import type { Given, Machines } from '../../../composition.ts';
import { asked, asleep, given, these, two, unlisted } from '../__setup__/given.ts';

const dev = '{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"}';
const lab =
    '{"label":"lab","mark":"machine","nested":false,"note":{"amount":{"unit":"count","value":2},"urgent":true},"page":"machine/lab"}';
const back = '{"label":"Machines","page":"machine/overview"}';

function code(error: unknown): string {
    return error === undefined ? '' : from(error).mode.code;
}

async function reads(
    handlers: Parameters<typeof asked>[0],
    inputs: readonly string[],
): Promise<readonly (readonly [string, unknown])[]> {
    const read = [];
    for (const input of inputs) {
        read.push(await asked(handlers, 'pages.read', input));
    }
    return read;
}

function page(name: string): string {
    return `{"page":"${name}"}`;
}

async function crew(): Promise<Document> {
    return await Promise.resolve(document({ says: '2 crew' }));
}

async function desks(): Promise<Document> {
    throw await Promise.resolve(asleep.of('the desks'));
}

// value: a page of the Machine space read over every machine, which says the scope, the span and the machines it was
// handed, and the machine where its part is off.
function fleet(machines: Machines): Given {
    return {
        machines,
        pages: [
            {
                every: async (
                    _context: Context,
                    scoped: readonly string[],
                    scope: string,
                    span: string,
                ) =>
                    await Promise.resolve(
                        document({ says: `${scope} ${span} ${scoped.join(',')}` }),
                    ),
                icon: 'pulse',
                id: 'load',
                on: async (_context: Context, machine: string) =>
                    await Promise.resolve(machine !== 'off'),
                order: 1,
                read: async (_context: Context, machine: string, span: string) =>
                    await Promise.resolve(document({ says: `${machine} ${span}` })),
                space: 'machine',
                title: 'Load',
            },
        ],
    };
}

// value: the pages of the Agent and OS spaces a proof hands the brick: two lists of Agent in one group, given out of
// their order, one of which its brick refuses; a list of OS its brick does not answer yet; and an outline of Agent.
function spaces(machines: Machines): Given {
    return {
        machines,
        pages: [
            {
                group: 'Crew',
                icon: 'box',
                id: 'desks',
                order: 2,
                space: 'agent',
                title: 'Desks',
                whole: desks,
            },
            {
                group: 'Crew',
                icon: 'agent',
                id: 'crew',
                order: 1,
                space: 'agent',
                title: 'Crew',
                whole: crew,
            },
            { group: 'Work', icon: 'flow', id: 'runs', order: 1, space: 'os', title: 'Runs' },
            {
                icon: 'shapes',
                id: 'atlas',
                order: 3,
                outline: true,
                space: 'agent',
                title: 'Atlas',
            },
        ],
    };
}

describe('read', () => {
    test('testTheTreeIsBuiltFromWhatThePartsGave', async () => {
        // Given - the pages the parts gave, and one machine
        const handlers = compose(given(these('dev')));

        // When - the tree is read
        const [tree, error] = await asked(handlers, 'navigation.read', '');

        // Then - the machine is an entry and a place, its groups the core's then the Machine space's, then Agent's
        expect(error).toBeUndefined();
        expect(tree).toBe(
            `{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[${dev}],"title":"Machines"}],"os":[],` +
                `"places":[{"back":${back},"entry":${dev},"groups":[` +
                '{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/dev/overview"},{"label":"Lamp","mark":"arrows","nested":false,"page":"machine/dev/lamp"},{"label":"Disk","mark":"database","nested":false,"page":"machine/dev/disk"}]},' +
                '{"entries":[{"label":"Team","mark":"server","nested":false,"page":"machine/dev/team"}],"title":"Agent"}]}],"waiting":{"inbox":0,"settings":0}}',
        );
    });

    test('testAMachineThatNeedsItsOwnerSaysHowManyThings', async () => {
        // Given - two machines, one of which needs its owner twice, and one page
        const counted = given(two);
        const handlers = compose({
            ...counted,
            needs: async (_context, machine) => await Promise.resolve(machine === 'lab' ? 2 : 0),
            pages: counted.pages.slice(0, 1),
        });

        // When - the tree is read
        const [tree, error] = await asked(handlers, 'navigation.read', '');

        // Then - the one that needs says how many, urgent, is an entry of the inbox, and what waits is the sum
        expect(error).toBeUndefined();
        expect(tree).toBe(
            `{"agent":[],"inbox":{"needs":[${lab}],"waits":[]},"machine":[{"entries":[${dev},${lab}],"title":"Machines"}],"os":[],"places":[` +
                `{"back":${back},"entry":${dev},"groups":[{"entries":[{"label":"Disk","mark":"database","nested":false,"page":"machine/dev/disk"}]}]},` +
                `{"back":${back},"entry":${lab},"groups":[{"entries":[{"label":"Disk","mark":"database","nested":false,"page":"machine/lab/disk"}]}]}],` +
                '"waiting":{"inbox":2,"settings":0}}',
        );
    });

    test('testMachinesThatAreNotListedAreAGroupThatSaysWhy', async () => {
        // Given - machines that could not be listed, and a build that gave no machine
        const handlers = compose(given(unlisted));

        // When - the tree and the pages are read
        const [tree, treeError] = await asked(handlers, 'navigation.read', '');
        const [, listError] = await asked(handlers, 'pages.list', '');
        const [none, noneError] = await asked(compose(given()), 'navigation.read', '');

        // Then - the group says why and lists nothing, the list fails by its code, and no machine lists none
        expect([tree, treeError]).toStrictEqual([
            '{"agent":[],"machine":[{"entries":[],"title":"Machines","unread":{"why":"the machine is asleep"}}],"os":[]}',
            undefined,
        ]);
        expect(code(listError)).toBe('navigation.fleet-unread');
        expect([none, noneError]).toStrictEqual([
            '{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[],"title":"Machines"}],"os":[],"waiting":{"inbox":0,"settings":0}}',
            undefined,
        ]);
    });

    test('testThePageOfAnOutlineIsAnEntryOfItsSpaceAlone', async () => {
        // Given - two outlines of the OS space, given out of their order, beside a page of blocks
        const outlined = given(these('dev'));
        const handlers = compose({
            ...outlined,
            pages: [
                ...outlined.pages.slice(0, 1),
                {
                    icon: 'shapes',
                    id: 'atlas',
                    order: 2,
                    outline: true,
                    space: 'os',
                    title: 'Atlas',
                },
                {
                    icon: 'checklist',
                    id: 'ledger',
                    order: 1,
                    outline: true,
                    space: 'os',
                    title: 'Ledger',
                },
            ],
        });

        // When - the tree, the list and the reads of an outline are asked
        const [tree, error] = await asked(handlers, 'navigation.read', '');
        const [listed, listError] = await asked(handlers, 'pages.list', '');
        const read = await reads(handlers, [page('os/ledger'), page('machine/dev/ledger')]);

        // Then - each is an entry of its space under Extensions by its order, listed by nothing, read absent
        expect(error).toBeUndefined();
        expect(tree).toBe(
            `{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[${dev}],"title":"Machines"}],` +
                '"os":[{"entries":[{"label":"Ledger","mark":"checklist","nested":false,"page":"os/ledger"},{"label":"Atlas","mark":"shapes","nested":false,"page":"os/atlas"}],"title":"Extensions"}],' +
                `"places":[{"back":${back},"entry":${dev},"groups":[{"entries":[{"label":"Disk","mark":"database","nested":false,"page":"machine/dev/disk"}]}]}],` +
                '"waiting":{"inbox":0,"settings":0}}',
        );
        expect([listed.includes('ledger'), listError]).toStrictEqual([false, undefined]);
        expect(read).toStrictEqual([
            ['{"state":"absent"}', undefined],
            ['{"state":"absent"}', undefined],
        ]);
    });

    test('testAPageIsReadByTheNameItsEntryOpens', async () => {
        // Given - the pages the parts gave, and two machines, one of which refuses
        const handlers = compose(given(two));

        // When - the pages are listed, each name is read, and a page that is no sound document
        const [listed, error] = await asked(handlers, 'pages.list', '');
        const read = await reads(
            handlers,
            [
                'machine/dev/disk',
                'machine/lab/disk',
                'machine/dev/overview',
                'machine/dev/moon',
                'agent/dev/disk',
            ].map(page),
        );
        const [, unsound] = await asked(handlers, 'pages.read', page('machine/odd/disk'));

        // Then - each page of blocks is listed per machine, a read answers a state, and only an unsound one fails
        expect([listed, error]).toStrictEqual([
            '{"pages":[{"page":"machine/dev/disk","title":"Disk"},{"page":"machine/dev/team","title":"Team"},{"page":"machine/lab/disk","title":"Disk"},{"page":"machine/lab/team","title":"Team"}]}',
            undefined,
        ]);
        expect(read).toStrictEqual([
            [
                '{"document":{"blocks":[],"says":"The disk of dev."},"kept":false,"state":"read"}',
                undefined,
            ],
            ['{"marked":"disk.asleep","why":"the machine is asleep","state":"unread"}', undefined],
            ['{"state":"absent"}', undefined],
            ['{"state":"absent"}', undefined],
            ['{"state":"absent"}', undefined],
        ]);
        expect(code(unsound)).toBe('navigation.unsound');
    });

    test('testThePlaceOfAMachineIsReadUnderTheNameItsEntryOpens', async () => {
        // Given - a space that reads the place of a machine, one of which refuses
        const placed = given(two);
        const handlers = compose({
            ...placed,
            place: async (_context, machine) => {
                if (machine === 'lab') {
                    throw asleep.of(machine);
                }
                return await Promise.resolve(document({ says: `${machine} is stopped.` }));
            },
        });

        // When - the pages are listed and each place is read, and a place in a build that gives none
        const [listed, error] = await asked(handlers, 'pages.list', '');
        const read = await reads(
            handlers,
            ['machine/dev', 'machine/lab', 'machine/moon', 'agent/dev'].map(page),
        );
        const none = await reads(compose(given(two)), [page('machine/dev')]);

        // Then - the place is listed before its pages and read for a machine that is there alone
        expect([listed, error]).toStrictEqual([
            '{"pages":[{"page":"machine/dev","title":"dev"},{"page":"machine/dev/disk","title":"Disk"},{"page":"machine/dev/team","title":"Team"},{"page":"machine/lab","title":"lab"},{"page":"machine/lab/disk","title":"Disk"},{"page":"machine/lab/team","title":"Team"}]}',
            undefined,
        ]);
        expect(read).toStrictEqual([
            [
                '{"document":{"blocks":[],"says":"dev is stopped."},"kept":false,"state":"read"}',
                undefined,
            ],
            ['{"marked":"disk.asleep","why":"the machine is asleep","state":"unread"}', undefined],
            ['{"state":"absent"}', undefined],
            ['{"state":"absent"}', undefined],
        ]);
        expect(none).toStrictEqual([['{"state":"absent"}', undefined]]);
    });

    test('testAPageOfEveryMachineIsReadOverItsScope', async () => {
        // Given - a page of every machine, three machines, one of which has its part off
        const handlers = compose(fleet(these('dev', 'off', 'lab')));

        // When - the tree, the list and each read are asked, and the page with no machine listed
        const [tree, error] = await asked(handlers, 'navigation.read', '');
        const [listed, listError] = await asked(handlers, 'pages.list', '');
        const read = await reads(handlers, [
            '{"page":"machine/load","span":"1h"}',
            '{"page":"machine/load","scope":"lab"}',
            '{"page":"machine/load","scope":"off"}',
            '{"page":"machine/dev/load","span":"24h"}',
            page('machine/moon'),
            page('agent/load'),
        ]);
        const unread = await reads(compose(fleet(unlisted)), [page('machine/load')]);

        // Then - it is one entry after the machines, listed first, read over its scope where its part is on
        const group =
            '{"entries":[{"label":"Load","mark":"pulse","nested":false,"page":"machine/load"}],"title":"Extensions"}';
        expect([tree.includes(`"title":"Machines"},${group}],"os":[]`), error]).toStrictEqual([
            true,
            undefined,
        ]);
        expect([listed, listError]).toStrictEqual([
            '{"pages":[{"page":"machine/load","title":"Load"},{"page":"machine/dev/load","title":"Load"},{"page":"machine/lab/load","title":"Load"}]}',
            undefined,
        ]);
        expect(read).toStrictEqual([
            [
                '{"document":{"blocks":[],"says":"all 1h dev,lab"},"kept":false,"state":"read"}',
                undefined,
            ],
            ['{"document":{"blocks":[],"says":"lab  lab"},"kept":false,"state":"read"}', undefined],
            [
                '{"document":{"blocks":[],"says":"all  dev,lab"},"kept":false,"state":"read"}',
                undefined,
            ],
            ['{"document":{"blocks":[],"says":"dev 24h"},"kept":false,"state":"read"}', undefined],
            ['{"state":"absent"}', undefined],
            ['{"state":"absent"}', undefined],
        ]);
        expect(unread).toStrictEqual([
            [
                '{"marked":"navigation.fleet-unread","why":"the machines could not be listed, so no page of a machine could be named","state":"unread"}',
                undefined,
            ],
        ]);
    });

    test('testAPageOfASpaceIsReadOnceUnderItsGroup', async () => {
        // Given - the pages of the Agent and OS spaces, with one machine, then with machines not listed
        const handlers = compose(spaces(these('dev')));

        // When - the trees, the list and each read are asked
        const [tree, error] = await asked(handlers, 'navigation.read', '');
        const [unlistedTree, unlistedError] = await asked(
            compose(spaces(unlisted)),
            'navigation.read',
            '',
        );
        const [listed, listError] = await asked(handlers, 'pages.list', '');
        const read = await reads(
            handlers,
            [
                'agent/crew',
                'agent/desks',
                'os/runs',
                'os/crew',
                'machine/dev/crew',
                'agent/atlas',
            ].map(page),
        );

        // Then - each is an entry under its group before Extensions, listed once, read once for its space
        const agent =
            '"agent":[{"entries":[{"label":"Crew","mark":"agent","nested":false,"page":"agent/crew"},{"label":"Desks","mark":"box","nested":false,"page":"agent/desks"}],"title":"Crew"},' +
            '{"entries":[{"label":"Atlas","mark":"shapes","nested":false,"page":"agent/atlas"}],"title":"Extensions"}]';
        const os =
            '"os":[{"entries":[{"label":"Runs","mark":"flow","nested":false,"page":"os/runs"}],"title":"Work"}]';
        expect([
            tree.startsWith(`{${agent},`),
            tree.includes(os),
            tree.includes('machine/dev/crew'),
            error,
        ]).toStrictEqual([true, true, false, undefined]);
        expect([
            unlistedTree.startsWith(`{${agent},`),
            unlistedTree.includes(os),
            unlistedError,
        ]).toStrictEqual([true, true, undefined]);
        expect([listed, listError]).toStrictEqual([
            '{"pages":[{"page":"agent/desks","title":"Desks"},{"page":"agent/crew","title":"Crew"}]}',
            undefined,
        ]);
        expect(read).toStrictEqual([
            ['{"document":{"blocks":[],"says":"2 crew"},"kept":false,"state":"read"}', undefined],
            ['{"marked":"disk.asleep","why":"the machine is asleep","state":"unread"}', undefined],
            ['{"state":"absent"}', undefined],
            ['{"state":"absent"}', undefined],
            ['{"state":"absent"}', undefined],
            ['{"state":"absent"}', undefined],
        ]);
    });
});
