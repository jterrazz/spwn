import { compose, over } from '../../composition.ts';
import { mac, pane, pluginWords, rows, run, states, told, unexplained } from './__setup__/mac.ts';
import { Runner, words } from './__setup__/runner.adapter.ts';

const unread = {
    'Local Network': 'not-read',
    Notifications: 'not-read',
    'Open at login': 'not-read',
    'Touch ID': 'not-read',
};

describe('permissions', () => {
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
            { ask: '', named: 'Open at login', state: 'granted', told: told({ 'Open at login': 'granted' }) },
            { ask: 'Open System Settings', named: 'Notifications', state: 'missing', told: told({ Notifications: 'missing' }) },
            { ask: 'Ask', named: 'Notifications', state: 'not-asked', told: told({ Notifications: 'not-asked' }) },
            { ask: 'Open System Settings', named: 'Touch ID', state: 'not-read', told: told() },
        ];

        // When - the permissions are listed for each
        const read = [];
        for (const one of cases) {
            const [, answered] = await run(over(mac(0), one.told), 'permissions', 'list');
            const listed = rows(answered);
            read.push({ row: listed.find((row) => row.name === one.named), unexplained: unexplained(listed) });
        }

        // Then - granted asks nothing, missing and not read open System Settings, not asked asks; only not read says why
        expect(read.map((one) => [one.row?.state, one.row?.ask])).toStrictEqual(
            cases.map((one) => [one.state, one.ask]),
        );
        expect(read.flatMap((one) => one.unexplained)).toStrictEqual([]);
    });

    test('testAnUnknownIsNeverGranted', async () => {
        // Given - windows that tell what is no state of a permission the window reads, then the window's own words
        const cases = [
            { told: told(), want: unread },
            { told: told({ 'Open at login': 'granted' }, new Error('closed')), want: unread },
            {
                told: told({ Notifications: 'true', 'Open at login': 'approved', 'Touch ID': 'Not asked' }),
                want: unread,
            },
            { told: told({ 'Open at login': '' }), want: unread },
            { told: told({ 'open-at-login': 'granted' }), want: unread },
            { told: told({ 'Local Network': 'granted' }), want: unread },
            { told: told({ 'Local Network': 'missing' }), want: unread },
            {
                told: told({ Notifications: 'not-asked', 'Open at login': 'granted', 'Touch ID': 'missing' }),
                want: {
                    'Local Network': 'not-read',
                    Notifications: 'not-asked',
                    'Open at login': 'granted',
                    'Touch ID': 'missing',
                },
            },
        ];

        // When - the permissions are listed for each
        const read = [];
        for (const one of cases) {
            const [exit, answered, refused] = await run(over(mac(0), one.told), 'permissions', 'list');
            read.push({ exit, refused, states: states(answered) });
        }

        // Then - each lists, and no path leads to granted but `granted` told of a permission the window reads
        expect(read).toStrictEqual(cases.map((one) => ({ exit: 0, refused: '', states: one.want })));
    });

    test('testEveryDeclaredOutcomeOfAsking', async () => {
        // Given - every way of asking: a pane opened, refusals by name and by state, settings that do not open
        const granted = told({ Notifications: 'granted' });
        const never = told({ Notifications: 'not-asked' });
        const cases = [
            {
                answered:
                    '{"permission":"Local Network","says":"System Settings is open on Privacy & Security, Local Network: give it to Spwn Next there"}\n',
                args: ['permissions', 'ask', 'Local Network'],
                door: mac(0),
                exit: 0,
                ran: [`/usr/bin/open ${pane}`],
                refused: '',
                told: told(),
            },
            {
                answered:
                    '{"permission":"Notifications","says":"System Settings is open on Notifications: give it to Spwn Next there"}\n',
                args: ['permissions', 'ask', 'Notifications'],
                door: mac(0),
                exit: 0,
                ran: ['/usr/bin/open x-apple.systempreferences:com.apple.Notifications-Settings.extension'],
                refused: '',
                told: never,
            },
            {
                answered:
                    '{"permission":"Touch ID","says":"System Settings is open on Touch ID & Password: give it to Spwn Next there"}\n',
                args: ['permissions', 'ask', 'Touch ID'],
                door: mac(0),
                exit: 0,
                ran: ['/usr/bin/open x-apple.systempreferences:com.apple.Touch-ID-Settings.extension'],
                refused: '',
                told: told(),
            },
            {
                answered: '',
                args: ['permissions', 'ask', 'local-network'],
                door: mac(0),
                exit: 2,
                ran: [],
                refused: 'permissions.no-permission: local-network',
                told: told(),
            },
            {
                answered: '',
                args: ['permissions', 'ask', 'Microphone'],
                door: mac(0),
                exit: 2,
                ran: [],
                refused: 'permissions.no-permission: Microphone',
                told: told(),
            },
            {
                answered: '',
                args: ['permissions', 'ask', 'accessibility'],
                door: mac(0),
                exit: 2,
                ran: [],
                refused: 'permissions.no-permission: accessibility',
                told: told(),
            },
            {
                answered: '',
                args: ['permissions', 'ask', 'Notifications'],
                door: mac(0),
                exit: 2,
                ran: [],
                refused: 'permissions.already-granted: Notifications',
                told: granted,
            },
            {
                answered: '',
                args: ['permissions', 'ask', 'Local Network'],
                door: mac(1),
                exit: 1,
                ran: [`/usr/bin/open ${pane}`],
                refused:
                    'permissions.not-opened: Privacy & Security, Local Network: LSOpenURLsWithRole() failed',
                told: told(),
            },
        ];

        // When - each is asked
        const read = [];
        for (const one of cases) {
            const [exit, answered, refused] = await run(over(one.door, one.told), ...one.args);
            read.push({ answered, exit, ran: words(one.door.asked), refused });
        }

        // Then - each answers its declared outcome, and runs the one fixed path of `open` or nothing
        expect(read).toStrictEqual(
            cases.map((one) => ({ answered: one.answered, exit: one.exit, ran: one.ran, refused: one.refused })),
        );
    });

    test('testTheTwoListsNeverShareAWord', async () => {
        // Given - the words a plugin's manifest may need in its machine, read from its schema
        const plugin = pluginWords(new URL('../../../../plugin/manifest.schema.json', import.meta.url));

        // When - the permissions the program asks of its Mac are listed, each as a manifest writes a word
        const [, answered] = await run(compose(mac(0)), 'permissions', 'list');
        const mine = Object.keys(states(answered)).map((name) => name.toLowerCase().replaceAll(' ', '-'));
        const shared = mine.flatMap((one) =>
            plugin.filter((word) => one === word || one.includes(word) || word.includes(one)),
        );

        // Then - the manifest names words, and no permission of the program is one of them, whatever its case and spaces
        expect(plugin.length).toBeGreaterThan(0);
        expect(mine).toHaveLength(4);
        expect(shared).toStrictEqual([]);
    });

    test('testADoorThatCannotRunOpenIsNotOpened', async () => {
        // Given - a door that runs no program
        const empty = new Runner({});

        // When - a permission is asked
        const [exit, , refused] = await run(over(empty, told()), 'permissions', 'ask', 'Open at login');

        // Then - it is a failure to open, never a permission asked
        expect(exit).toBe(1);
        expect(refused.startsWith('permissions.not-opened: General, Login Items: ')).toBe(true);
    });
});
