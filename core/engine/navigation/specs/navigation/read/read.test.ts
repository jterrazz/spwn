import { from } from '../../../../../kernel/failure/mode.ts';
import { document } from '../../../../../kernel/page/page.ts';
import { compose } from '../../../composition.ts';
import {
    asked,
    asleep,
    fleet,
    given,
    opening,
    spaces,
    these,
    two,
    unlisted,
} from '../__setup__/given.ts';

const dev = '{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"}';
const lab =
    '{"label":"lab","mark":"machine","nested":false,"note":{"amount":{"unit":"count","value":2},"urgent":true},"page":"machine/lab"}';
const back = '{"label":"Machines","page":"machine/overview"}';
const disk =
    '{"entries":[{"label":"Disk","mark":"database","nested":false,"page":"machine/disk"}],"title":"Extensions"}';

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

describe('read', () => {
    test('testTheTreeIsBuiltFromWhatThePartsGave', async () => {
        // Given - the pages the parts gave, and one machine
        const handlers = compose(given(these('dev')));

        const untitled = compose({
            machines: these('dev'),
            pages: [{ icon: 'shapes', id: 'ghost', order: 1, outline: true, title: '' }],
        });

        // When - the tree is read, then a tree of a page that has no title
        const [tree, error] = await asked(handlers, 'navigation.read', '');
        const [, unsound] = await asked(untitled, 'navigation.read', '');

        // Then - the machine is an entry and a place, its group the core's pages then the Machine space's
        expect(error).toBeUndefined();
        expect(code(unsound)).toBe('navigation.unlisted');
        expect(tree).toBe(
            `{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[${dev}],"title":"Machines"},${disk}],"os":[],` +
                `"places":[{"back":${back},"entry":${dev},"groups":[` +
                '{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/dev/overview"},{"label":"Lamp","mark":"arrows","nested":false,"page":"machine/dev/lamp"},{"label":"Disk","mark":"database","nested":false,"page":"machine/dev/disk"}]}]}],"waiting":{"inbox":0,"settings":0}}',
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
            `{"agent":[],"inbox":{"needs":[${lab}],"waits":[]},"machine":[{"entries":[${dev},${lab}],"title":"Machines"},${disk}],"os":[],"places":[` +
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
            `{"agent":[],"machine":[{"entries":[],"title":"Machines","unread":{"why":"the machine is asleep"}},${disk}],"os":[]}`,
            undefined,
        ]);
        expect(code(listError)).toBe('navigation.fleet-unread');
        expect([none, noneError]).toStrictEqual([
            `{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[],"title":"Machines"},${disk}],"os":[],"waiting":{"inbox":0,"settings":0}}`,
            undefined,
        ]);
    });

    test('the machines always there are named first though the others could not be listed, the refusal said in a group beside them (R4)', async () => {
        // Given - machines that could not be listed, beside one machine that is always there
        const handlers = compose({ ...given(unlisted), here: ['mac'] });
        const mac = '{"label":"mac","mark":"machine","nested":false,"page":"machine/mac"}';

        // When - the tree and the pages are read, then a page of the machine there and one of a machine not listed
        const [tree, treeError] = await asked(handlers, 'navigation.read', '');
        const [listed, listError] = await asked(handlers, 'pages.list', '');
        const [here, other] = await reads(handlers, [
            page('machine/mac/disk'),
            page('machine/dev/disk'),
        ]);

        // Then - the machine there is an entry and a place, the refusal a group beside it; its pages are listed and read
        expect([tree, treeError]).toStrictEqual([
            `{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[${mac}],"title":"Machines"},{"entries":[],"unread":{"why":"the machine is asleep"}},${disk}],"os":[],` +
                `"places":[{"back":${back},"entry":${mac},"groups":[` +
                '{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/mac/overview"},{"label":"Lamp","mark":"arrows","nested":false,"page":"machine/mac/lamp"},{"label":"Disk","mark":"database","nested":false,"page":"machine/mac/disk"}]}]}],"waiting":{"inbox":0,"settings":0}}',
            undefined,
        ]);
        expect([listed, listError]).toStrictEqual([
            '{"pages":[{"page":"machine/mac/disk","title":"Disk"}]}',
            undefined,
        ]);
        expect([here?.[0].includes('The disk of mac.'), here?.[1], other?.[0]]).toStrictEqual([
            true,
            undefined,
            '{"marked":"navigation.fleet-unread","why":"the machines could not be listed, so no page of a machine could be named","state":"unread"}',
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
        const odd = given(these('odd'));
        const [, unsound] = await asked(compose(odd), 'pages.read', page('machine/odd/disk'));

        // Then - each page of blocks is listed per machine, a read answers a state, and only an unsound one fails
        expect([listed, error]).toStrictEqual([
            '{"pages":[{"page":"machine/dev/disk","title":"Disk"},{"page":"machine/lab/disk","title":"Disk"}]}',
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

    test('a page of a machine that is not listed is absent, and its part is never asked', async () => {
        // Given - one machine that is there, and a part that keeps each machine it is asked to read
        const asks: string[] = [];
        const handlers = compose({
            machines: these('dev'),
            pages: [
                {
                    icon: 'database',
                    id: 'disk',
                    order: 1,
                    read: async (_context, machine) => {
                        asks.push(machine);
                        return await Promise.resolve(document({ says: machine }));
                    },
                    space: 'machine',
                    title: 'Disk',
                },
            ],
        });

        // When - its page is read under a name that climbs, a machine unknown, one with a space and one with a NUL
        const read = await reads(handlers, [
            '{"page":"machine/../disk"}',
            '{"page":"machine/moon/disk"}',
            '{"page":"machine/de v/disk"}',
            String.raw`{"page":"machine/dev\u0000/disk"}`,
            '{"page":"machine/dev/disk"}',
        ]);
        const unlistedRead = await reads(compose(given(unlisted)), [page('machine/dev/disk')]);

        // Then - each is absent and only the machine that is there is read; machines not listed say why
        expect({ asks, read, unlistedRead }).toStrictEqual({
            asks: ['dev'],
            read: [
                ['{"state":"absent"}', undefined],
                ['{"state":"absent"}', undefined],
                ['{"state":"absent"}', undefined],
                ['{"state":"absent"}', undefined],
                ['{"document":{"blocks":[],"says":"dev"},"kept":false,"state":"read"}', undefined],
            ],
            unlistedRead: [
                [
                    '{"marked":"navigation.fleet-unread","why":"the machines could not be listed, so no page of a machine could be named","state":"unread"}',
                    undefined,
                ],
            ],
        });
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
            '{"pages":[{"page":"machine/dev","title":"dev"},{"page":"machine/dev/disk","title":"Disk"},{"page":"machine/lab","title":"lab"},{"page":"machine/lab/disk","title":"Disk"}]}',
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

    test('a page of the Machine space read once is an entry of its group before Extensions, listed and read once', async () => {
        // Given - two lists of one group given out of their order, a list not answered yet, and an outline
        const handlers = compose(spaces(these('dev')));

        // When - the tree, then with machines not listed, the list and each read are asked
        const [tree, error] = await asked(handlers, 'navigation.read', '');
        const [unlistedTree] = await asked(compose(spaces(unlisted)), 'navigation.read', '');
        const [listed, listError] = await asked(handlers, 'pages.list', '');
        const read = await reads(
            handlers,
            ['machine/images', 'machine/templates', 'machine/plugins', 'machine/atlas'].map(page),
        );

        // Then - each is an entry of the Machine tree under its group, and of no machine's place; the lists are read once
        const groups =
            '{"entries":[{"label":"Templates","mark":"box","nested":false,"page":"machine/templates"},{"label":"Images","mark":"database","nested":false,"page":"machine/images"}],"title":"Library"},' +
            '{"entries":[{"label":"Plugins","mark":"shapes","nested":false,"page":"machine/plugins"}],"title":"Store"},' +
            '{"entries":[{"label":"Atlas","mark":"checklist","nested":false,"page":"machine/atlas"}],"title":"Extensions"}';
        expect({ error, listed: [listed, listError], read, tree, unlistedTree }).toStrictEqual({
            error: undefined,
            listed: [
                '{"pages":[{"page":"machine/images","title":"Images"},{"page":"machine/templates","title":"Templates"}]}',
                undefined,
            ],
            read: [
                [
                    '{"document":{"blocks":[],"says":"2 images"},"kept":false,"state":"read"}',
                    undefined,
                ],
                [
                    '{"marked":"disk.asleep","why":"the machine is asleep","state":"unread"}',
                    undefined,
                ],
                ['{"state":"absent"}', undefined],
                ['{"state":"absent"}', undefined],
            ],
            tree:
                `{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[${dev}],"title":"Machines"},${groups}],"os":[],` +
                `"places":[{"back":${back},"entry":${dev},"groups":[]}],"waiting":{"inbox":0,"settings":0}}`,
            unlistedTree: `{"agent":[],"machine":[{"entries":[],"title":"Machines","unread":{"why":"the machine is asleep"}},${groups}],"os":[]}`,
        });
    });

    test('a list that opens a thing is read with the rest of a name longer than a page of a machine, and listed once (D6)', async () => {
        // Given - a list that opens a thing under its name, beside a list that opens none, and a machine there
        const handlers = compose(opening(these('dev')));

        // When - the list, a thing under it, a thing under the other list and a name as long as a machine's page are read
        const [listed] = await asked(handlers, 'pages.list', '');
        const read = await reads(
            handlers,
            [
                'machine/shelf',
                'machine/shelf/yours/plugin/tools',
                'machine/shelf/@studio/pack/web tools',
                'machine/images/yours/plugin/tools',
                'machine/shelf/yours',
                'machine/shelf/yours/../x',
            ].map(page),
        );

        // Then - the list is read with what its name holds past it, none for the list alone; a list that opens none, a
        // name a page of a machine could hold, and a name with a step back, are absent; the list is listed once
        expect({ listed, read }).toStrictEqual({
            listed: '{"pages":[{"page":"machine/shelf","title":"Shelf"},{"page":"machine/images","title":"Images"}]}',
            read: [
                ['{"document":{"blocks":[],"says":"opened \\"\\""},"kept":false,"state":"read"}', undefined],
                [
                    '{"document":{"blocks":[],"says":"opened \\"yours/plugin/tools\\""},"kept":false,"state":"read"}',
                    undefined,
                ],
                [
                    '{"document":{"blocks":[],"says":"opened \\"@studio/pack/web tools\\""},"kept":false,"state":"read"}',
                    undefined,
                ],
                ['{"state":"absent"}', undefined],
                ['{"state":"absent"}', undefined],
                ['{"state":"absent"}', undefined],
            ],
        });
    });

    test('the Agent and OS spaces hold no page: their trees are empty, and a name under agent or os reads absent', async () => {
        // Given - what the Agent and OS spaces gave in the oracle: a list of each, an outline, and a page of a machine
        const handlers = compose(spaces(these('dev')));

        // When - the tree, the list and the reads of their names are asked
        const [tree] = await asked(handlers, 'navigation.read', '');
        const [listed] = await asked(handlers, 'pages.list', '');
        const read = await reads(
            handlers,
            [
                'agent/crew',
                'os/runs',
                'os/ledger',
                'agent/team',
                'machine/dev/team',
                'agent/dev',
                'agent/dev/team',
                'os/overview',
            ].map(page),
        );

        // Then - the three trees stand, the Agent and OS ones empty; none of their pages is listed or read
        expect({
            agent: tree.startsWith('{"agent":[],'),
            listed: ['crew', 'runs', 'ledger', 'team'].filter((one) => listed.includes(one)),
            os: tree.includes(',"os":[],'),
            read: read.map(([written]) => written),
            team: tree.includes('team'),
        }).toStrictEqual({
            agent: true,
            listed: [],
            os: true,
            read: Array.from({ length: 8 }, () => '{"state":"absent"}'),
            team: false,
        });
    });
});
