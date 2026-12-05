import {
    back,
    entry,
    everywhere,
    group,
    inbox,
    line,
    listed,
    machineMarked,
    machinePlace,
    macMarked,
    navigation,
    note,
    place,
    quantity,
    soundNavigation,
    stamp,
    unread,
    waiting,
} from '../page.ts';
import type { Navigation } from '../page.ts';

const overview = entry({ label: 'Overview', mark: 'home', page: 'machine/overview' });
const dev = entry({ label: 'dev', mark: 'machine', page: 'machine/dev' });
const toMachines = back({ label: 'Machines', page: 'machine/overview' });

const two = note({ amount: quantity({ unit: 'count', value: 2 }), urgent: true });
const nested = entry({ label: 'dev', mark: 'd1', nested: true, note: two, page: 'machine/dev' });
const busy = unread({ why: 'the engine is busy' });
const underDev = group({
    entries: [entry({ label: 'Disk', mark: 'page', page: 'machine/dev/disk' })],
});

const read = navigation({
    inbox: inbox({ needs: [dev] }),
    machine: [group({ entries: [overview, nested] }), group({ title: 'Extensions', unread: busy })],
    places: [place({ back: toMachines, entry: dev, groups: [underDev] })],
    waiting: waiting({ inbox: 2 }),
});

const wanted =
    '{"agent":[],"inbox":{"needs":[{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"}],"waits":[]},"machine":[' +
    '{"entries":[{"label":"Overview","mark":"home","nested":false,"page":"machine/overview"},{"label":"dev","mark":"d1","nested":true,"note":{"amount":{"unit":"count","value":2},"urgent":true},"page":"machine/dev"}]},' +
    '{"entries":[],"title":"Extensions","unread":{"why":"the engine is busy"}}],' +
    '"os":[],"places":[{"back":{"label":"Machines","page":"machine/overview"},"entry":{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"},' +
    '"groups":[{"entries":[{"label":"Disk","mark":"page","nested":false,"page":"machine/dev/disk"}]}]}],' +
    '"waiting":{"inbox":2,"settings":0}}';

const wiki = entry({ label: 'Wiki', mark: 'book', page: 'os/wiki' });
const disk = entry({ label: 'Disk', mark: 'page', page: 'machine/lab/disk' });
const agents = entry({ label: 'Agents', page: 'agent/agents' });
const astray = place({ back: toMachines, entry: dev, groups: [group({ entries: [disk] })] });

const refused: readonly (readonly [string, Navigation, string])[] = [
    [
        'a group not read that lists',
        navigation({ os: [group({ entries: [wiki], unread: unread() })] }),
        'group 1 of the space os was not read, and lists entries',
    ],
    [
        'an entry with no mark',
        navigation({ agent: [group({ entries: [agents] })] }),
        'an entry of group 1 of the space agent has no label, no mark or opens no page',
    ],
    [
        'a place whose entry is named under another',
        navigation({ places: [astray] }),
        'the entry machine/lab/disk of the place machine/dev is not named under machine/dev',
    ],
    [
        'an entry of the inbox that opens no page',
        navigation({ inbox: inbox({ waits: [entry({ label: 'dev', mark: 'machine' })] }) }),
        'an entry of the inbox has no label, no mark or opens no page',
    ],
];

describe('navigation', () => {
    test('testANavigationIsWrittenAsItIsRead', () => {
        // Given - a navigation with a machine tree, a place, an inbox and what waits

        // Then - it is sound, and written key for key: the three spaces always, empty lists, absent keys left out
        expect(soundNavigation(read)).toBe('');
        expect(JSON.stringify(read)).toBe(wanted);
    });

    test('testANavigationIsWrittenAsItIsRead: a page is named once, and listed with its line', () => {
        // Given - a machine named as a place, and a page listed with the line it reads where it is not open
        const reading = line({ says: '2 GB free', state: stamp({ text: 'ok', tone: 'ok' }) });
        const listing = listed({ page: machinePlace('dev'), reading, title: 'dev' });

        // Then - the place is `machine/<machine>`, and the listing is written key for key
        expect([machinePlace('dev'), everywhere]).toStrictEqual(['machine/dev', 'all']);
        expect(JSON.stringify(listing)).toBe(
            '{"page":"machine/dev","reading":{"says":"2 GB free","state":{"text":"ok","tone":"ok"}},"title":"dev"}',
        );
    });

    test('a place may open on its own page, its Home, and still names no page of another (D10)', () => {
        // Given - a place whose first entry is the place itself, and one whose entry only shares its name's start
        const homed = place({
            back: toMachines,
            entry: dev,
            groups: [
                group({ entries: [entry({ label: 'Home', mark: 'grid', page: 'machine/dev' })] }),
            ],
        });
        const shared = place({
            back: toMachines,
            entry: dev,
            groups: [
                group({
                    entries: [entry({ label: 'Disk', mark: 'page', page: 'machine/device' })],
                }),
            ],
        });

        // Then - the first is sound, the second refused
        expect(soundNavigation(navigation({ places: [homed] }))).toBe('');
        expect(soundNavigation(navigation({ places: [shared] }))).toBe(
            'the entry machine/device of the place machine/dev is not named under machine/dev',
        );
    });

    test('a Mac is marked by its icon, flat, and each machine a Mac runs by the dot of the next data colour, nested, the first again after the last (D23)', () => {
        // Given - ten machines a Mac runs, counted from the first

        // When - each is marked
        const marked = Array.from({ length: 10 }, (_, at) => machineMarked(at));

        // Then - a Mac says its icon; the machines take the eight data colours in the window's order, then start again
        expect([macMarked, marked.map((one) => `${one.mark}:${String(one.nested)}`)]).toStrictEqual(
            [
                { mark: 'mac', nested: false },
                [
                    'blue:true',
                    'purple:true',
                    'teal:true',
                    'indigo:true',
                    'pink:true',
                    'sky:true',
                    'lilac:true',
                    'slate:true',
                    'blue:true',
                    'purple:true',
                ],
            ],
        );
    });

    test.each(refused)(
        'testANavigationIsWrittenAsItIsRead: %s is refused',
        (_name, given, want) => {
            // Given - a navigation that is not sound

            // Then - it is refused in words
            expect(soundNavigation(given)).toBe(want);
        },
    );
});
