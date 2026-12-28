import {
    mac,
    pluginWords,
    rows,
    run,
    states,
    told,
    unexplained,
} from '../../../__tests__/permissions/mac.ts';
import { words } from '../../../__tests__/permissions/runner.adapter.ts';
import { compose, over } from '../../../composition.ts';

const unread = {
    'Local Network': 'not-read',
    Notifications: 'not-read',
    'Open at login': 'not-read',
    'Touch ID': 'not-read',
};

// value: what windows tell that is no state of a permission the window reads, a name in another case or other letters
// among them, what the window's last ask found of Local Network, then the window's own words, each with the states the
// list reads of it.
const unknowns = [
    { told: told(), want: unread },
    { told: told({ 'Open at login': 'granted' }, new Error('closed')), want: unread },
    {
        told: told({
            Notifications: 'true',
            'Open at login': 'approved',
            'Touch ID': 'Not asked',
        }),
        want: unread,
    },
    { told: told({ 'Open at login': '' }), want: unread },
    { told: told({ 'open-at-login': 'granted' }), want: unread },
    {
        told: told({ notifications: 'granted', 'OPEN AT LOGIN': 'granted', 'touch id': 'granted' }),
        want: unread,
    },
    { told: told({ 'Local Network': 'granted' }), want: { ...unread, 'Local Network': 'granted' } },
    { told: told({ 'Local Network': 'missing' }), want: { ...unread, 'Local Network': 'missing' } },
    { told: told({ 'Local Network': 'allowed' }), want: unread },
    {
        told: told({
            Notifications: 'not-asked',
            'Open at login': 'granted',
            'Touch ID': 'missing',
        }),
        want: {
            'Local Network': 'not-read',
            Notifications: 'not-asked',
            'Open at login': 'granted',
            'Touch ID': 'missing',
        },
    },
];

describe('list', () => {
    test('testTheListIsThePermissionsPageAndNothingToldReadsNotRead', async () => {
        // Given - a Mac whose window told the engine nothing
        const door = mac(0);

        // When - the permissions are listed
        const [exit, answered, refused] = await run(compose(door), 'permissions', 'list');

        // Then - the four of the page, each not read and saying why, and no program of the Mac ran
        const want =
            '{"permissions":[' +
            '{"name":"Local Network","reason":"Spwn reaches the VMs it runs on this Mac and your Macs nearby.","required":true,"place":"Privacy & Security, Local Network","state":"not-read","unread":"macOS says it to no app before it asks you, so nothing reads it: give it in Privacy & Security, Local Network","ask":"Open System Settings"},' +
            '{"name":"Open at login","reason":"Spwn opens when you log in, in the menu bar.","required":false,"place":"General, Login Items","state":"not-read","unread":"the window of Spwn Next reads it, and has told the engine nothing yet","ask":"Open System Settings"},' +
            '{"name":"Notifications","reason":"Spwn tells you when a long act ends or needs you.","required":false,"place":"Notifications","state":"not-read","unread":"the window of Spwn Next reads it, and has told the engine nothing yet","ask":"Open System Settings"},' +
            '{"name":"Touch ID","reason":"Touch ID confirms each password or key that leaves this Mac.","required":false,"place":"Touch ID & Password","state":"not-read","unread":"the window of Spwn Next reads it, and has told the engine nothing yet","ask":"Open System Settings"}]}\n';
        expect([exit, answered, refused]).toStrictEqual([0, want, '']);
        expect(unexplained(rows(answered))).toStrictEqual([]);
        expect(words(door.asked)).toStrictEqual([]);
    });

    test('testEachStateARowCanBe', async () => {
        // Given - a window that tells each state a row can be
        const cases = [
            {
                ask: '',
                named: 'Open at login',
                state: 'granted',
                told: told({ 'Open at login': 'granted' }),
            },
            {
                ask: 'Open System Settings',
                named: 'Notifications',
                state: 'missing',
                told: told({ Notifications: 'missing' }),
            },
            {
                ask: 'Ask',
                named: 'Notifications',
                state: 'not-asked',
                told: told({ Notifications: 'not-asked' }),
            },
            { ask: 'Open System Settings', named: 'Touch ID', state: 'not-read', told: told() },
        ];

        // When - the permissions are listed for each
        const read = [];
        for (const one of cases) {
            const [, answered] = await run(over(mac(0), one.told), 'permissions', 'list');
            const listed = rows(answered);
            read.push({
                row: listed.find((row) => row.name === one.named),
                unexplained: unexplained(listed),
            });
        }

        // Then - granted asks nothing, missing and not read open System Settings, not asked asks; only not read says why
        expect(read.map((one) => [one.row?.state, one.row?.ask])).toStrictEqual(
            cases.map((one) => [one.state, one.ask]),
        );
        expect(read.flatMap((one) => one.unexplained)).toStrictEqual([]);
    });

    test('testAnUnknownIsNeverGranted', async () => {
        // Given - windows that tell what is no state of a permission the window reads, then the window's own words
        const cases = unknowns;

        // When - the permissions are listed for each
        const read = [];
        for (const one of cases) {
            const [exit, answered, refused] = await run(
                over(mac(0), one.told),
                'permissions',
                'list',
            );
            read.push({ exit, refused, states: states(answered) });
        }

        const closed = told({}, new Error('closed'));
        const [, failed] = await run(over(mac(0), closed), 'permissions', 'list');
        const why = rows(failed).find((row) => row.name === 'Open at login')?.unread;

        // Then - each lists; only `granted` told leads to granted, Local Network as its last ask found it
        expect(read).toStrictEqual(
            cases.map((one) => ({ exit: 0, refused: '', states: one.want })),
        );
        expect(why).toBe('what the window of Spwn Next told could not be read');
    });

    test('testTheTwoListsNeverShareAWord', async () => {
        // Given - the words a plugin's manifest may need in its machine, read from its schema
        const plugin = pluginWords(
            new URL('../../../../../plugin/manifest.schema.json', import.meta.url),
        );

        // When - the permissions the program asks of its Mac are listed, each as a manifest writes a word
        const [, answered] = await run(compose(mac(0)), 'permissions', 'list');
        const mine = Object.keys(states(answered)).map((name) =>
            name.toLowerCase().replaceAll(' ', '-'),
        );
        const shared = mine.flatMap((one) =>
            plugin.filter((word) => one === word || one.includes(word) || word.includes(one)),
        );

        // Then - the manifest names words, and no permission of the program is one of them, whatever its case and spaces
        expect(plugin.length).toBeGreaterThan(0);
        expect(mine).toHaveLength(4);
        expect(shared).toStrictEqual([]);
    });
});
