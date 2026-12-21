import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose, judging } from '../../../composition.ts';
import type { Checked } from '../../../composition.ts';
import type { Row } from '../../../contract/rows.ts';
import { expecting, library } from '../__setup__/library.ts';

const context = background();

const clock = (): Date => new Date('2026-12-15T12:00:00Z');

// value: what the file of a Mac that hosts expects of its Security and of its Identity, as the owner's `layer-host`
// and `layer-base` write it.
const host = {
    'automatic-updates': 'on',
    filevault: 'on',
    gatekeeper: 'on',
    'pending-updates': 'none',
    'remote-login': 'off',
    'screen-lock': '5m',
    sip: 'on',
    'ssh-key': 'present',
};

const plist = '/Library/Preferences/com.apple.SoftwareUpdate.plist';

function extract(key: string): readonly string[] {
    return ['plutil', '-extract', key, 'raw', '-o', '-', plist];
}

const key = [
    '/bin/sh',
    '-c',
    'test -f "$HOME/$1" && echo present || echo absent',
    'sh',
    '.ssh/id_ed25519',
];

// value: a Mac in order but for two things: its screen locks after fifteen minutes, and it answers ssh.
function aMac(dev: Machine): Machine {
    return dev
        .answer('true\n', 0, ...extract('CriticalUpdateInstall'))
        .answer('FileVault is On.\n', 0, 'fdesetup', 'status')
        .answer('assessments enabled\n', 0, 'spctl', '--status')
        .answer('2026-12-15T03:00:00Z\n', 0, ...extract('LastSuccessfulDate'))
        .answer('0\n', 0, ...extract('RecommendedUpdates'))
        .answer(
            'You need administrator access to run this tool\n',
            0,
            'systemsetup',
            '-getremotelogin',
        )
        .answer('\t"com.openssh.sshd" => enabled\n', 0, 'launchctl', 'print-disabled', 'system')
        .answer('screenLock delay is 900 seconds\n', 0, 'sysadminctl', '-screenLock', 'status')
        .answer('AC Power:\n', 0, 'pmset', '-g', 'custom')
        .answer(' displaysleep 10\n', 0, 'pmset', '-g')
        .answer('System Integrity Protection status: enabled.\n', 0, 'csrutil', 'status')
        .answer('present\n', 0, ...key);
}

function checked(more: Partial<Checked> = {}): Checked {
    return { clock, declared: expecting(host), ...library(), ...more };
}

const lockFix =
    'On a laptop check the display sleep timer too. Set the delay in System Settings, Lock Screen, under Require password after the screen saver begins or the display is turned off.';

const loginFix = 'Turn Remote Login on or off in System Settings, General, Sharing.';

// value: why a check of the store a plugin of the source `fleet` gives too is not read.
function twice(name: string): string {
    return `the check ${name} is given by @fleet/shadow and @spwn/${name}: one plugin of the Library gives a check, and none answers for another's`;
}

// value: a check that reads the value its file expects.
function check(item: string, want: string, have: string): Row {
    return { have, item, kind: 'check', state: 'as expected', want };
}

describe('checks', () => {
    afterEach(settled);

    test('testOneReadAnswersARowPerAppAndPerCheckAndTheirVerdict: the apps first, then the checks by name, then the count of those that differ', async () => {
        // Given - a Mac that follows a file expecting its Security and Identity checks, with two apps the plugin brick knows
        const given = checked({
            items: async () =>
                await Promise.resolve([
                    {
                        kept: { manager: 'brew', pkg: 'ripgrep', version: '14.1.0' },
                        named: true,
                        plugin: '@spwn/ripgrep',
                    },
                    { named: true, picks: { manager: 'brew', pkg: 'fd' }, plugin: '@spwn/fd' },
                ]),
        });
        const dev = aMac(newMachine('dev', compose(undefined, [], undefined, { checked: given })));

        // When - its rows are read
        const judged = await judging(given)(context, dev);

        // Then - one row per app and per check, and the verdict counts the three that differ
        expect(judged).toStrictEqual({
            rows: [
                {
                    have: '14.1.0',
                    item: '@spwn/ripgrep',
                    kind: 'item',
                    manager: 'brew',
                    package: 'ripgrep',
                    state: 'present',
                },
                {
                    fix: 'spwn-next machinefile apply',
                    item: '@spwn/fd',
                    kind: 'item',
                    manager: 'brew',
                    package: 'fd',
                    state: 'absent',
                },
                check('automatic-updates', 'on', 'on'),
                check('filevault', 'on', 'on'),
                check('gatekeeper', 'on', 'on'),
                check('pending-updates', 'none', 'none'),
                {
                    fix: loginFix,
                    have: 'on',
                    item: 'remote-login',
                    kind: 'check',
                    state: 'needs a look',
                    want: 'off',
                },
                {
                    fix: lockFix,
                    have: '15m',
                    item: 'screen-lock',
                    kind: 'check',
                    state: 'needs a look',
                    want: '5m',
                },
                check('sip', 'on', 'on'),
                check('ssh-key', 'present', 'present'),
            ],
            verdict: { differ: 3, says: '3 differ', unread: 0 },
        });
    });

    test('testAReadRunsReadsAloneAsTheUser: every word the machine ran is a read of a check, each once', async () => {
        // Given - the same Mac, with no app
        const store = library();
        let scans = 0;
        const given = checked({
            plugins: async (scope) => {
                scans += 1;
                return (await store.plugins?.(scope)) ?? [];
            },
        });
        const dev = aMac(newMachine('dev', compose(undefined, [], undefined, { checked: given })));

        // When - its rows are read
        const read = judging(given);
        await read(context, dev);

        // Then - the machine ran the reads of its checks, by name, and nothing else
        expect(dev.ran).toStrictEqual(
            [
                extract('CriticalUpdateInstall'),
                ['fdesetup', 'status'],
                ['spctl', '--status'],
                extract('LastSuccessfulDate'),
                extract('RecommendedUpdates'),
                ['systemsetup', '-getremotelogin'],
                ['launchctl', 'print-disabled', 'system'],
                ['sysadminctl', '-screenLock', 'status'],
                ['pmset', '-g', 'custom'],
                ['pmset', '-g'],
                ['csrutil', 'status'],
                key,
            ].map((words) => words.join(' ')),
        );
        expect(scans).toBe(1);
        await read(context, dev);
        expect(scans).toBe(2);
    });

    test('testOneCheckIsReadAloneByItsName: only the check named runs its words and is its row, with no app', async () => {
        // Given - the same Mac, with two apps the plugin brick knows
        const given = checked({
            items: async () =>
                await Promise.resolve([
                    { named: true, picks: { manager: 'brew', pkg: 'fd' }, plugin: '@spwn/fd' },
                ]),
        });
        const dev = aMac(newMachine('dev', compose(undefined, [], undefined, { checked: given })));

        // When - its screen lock alone is read, then a check its file does not expect
        const judged = await judging(given)(context, dev, 'screen-lock');
        const unexpected = await judging(given)(context, dev, 'time-machine');

        // Then - the machine ran the read of the screen lock and nothing else, and its row is the answer's one row
        expect([dev.ran, judged, unexpected]).toStrictEqual([
            ['sysadminctl -screenLock status', 'pmset -g custom', 'pmset -g'],
            {
                rows: [
                    {
                        fix: lockFix,
                        have: '15m',
                        item: 'screen-lock',
                        kind: 'check',
                        state: 'needs a look',
                        want: '5m',
                    },
                ],
                verdict: { differ: 1, says: '1 differ', unread: 0 },
            },
            { rows: [], verdict: { differ: 0, says: 'No observations', unread: 0 } },
        ]);
    });

    test('testAMachineInOrderSaysSo: every check as expected and no app that differs is In order', async () => {
        // Given - a Mac whose screen locks at once and that answers no ssh
        const given = checked();
        const dev = aMac(newMachine('dev', compose(undefined, [], undefined, { checked: given })))
            .answer('screenLock delay is immediate\n', 0, 'sysadminctl', '-screenLock', 'status')
            .answer(
                '\t"com.openssh.sshd" => disabled\n',
                0,
                'launchctl',
                'print-disabled',
                'system',
            );

        // When - its rows are read
        const judged = await judging(given)(context, dev);

        // Then - no row differs
        expect([judged.verdict, judged.rows.map((row) => row.state)]).toStrictEqual([
            { differ: 0, says: 'In order', unread: 0 },
            Array.from({ length: 8 }, () => 'as expected'),
        ]);
    });

    test('testWhatCannotBeReadIsARowThatSaysSoNeverARefusal: a machine that runs nothing, a tool it lacks and apps refused are each unknown', async () => {
        // Given - a machine unplugged; one that lacks every tool; and a reader of the apps that refuses
        const given = checked({
            declared: expecting({ filevault: 'on', 'screen-lock': '5m' }),
            items: async () =>
                await Promise.reject(
                    new Error(
                        'the records of dev cannot be read: Authorization: Bearer abcdef0123456789abcdef0123456789',
                    ),
                ),
        });
        const part = compose(undefined, [], undefined, { checked: given });
        const unplugged = newMachine('dev', part).unplug();
        const bare = newMachine('dev', part);

        // When - each is read
        const read = [
            await judging(given)(context, unplugged),
            await judging(given)(context, bare),
        ];

        // Then - every row says why it was not read, with no secret a tool wrote, and the verdict says how many were not
        expect(read.map((one) => one.verdict)).toStrictEqual([
            { differ: 0, says: '3 not read', unread: 3 },
            { differ: 0, says: '3 not read', unread: 3 },
        ]);
        expect(read[1]?.rows).toStrictEqual([
            {
                item: 'plugins',
                kind: 'item',
                state: 'unknown',
                why: 'the records of dev cannot be read: Authorization: Bearer withheld',
            },
            {
                item: 'filevault',
                kind: 'check',
                state: 'unknown',
                want: 'on',
                why: '`fdesetup status` did not say it',
            },
            {
                item: 'screen-lock',
                kind: 'check',
                state: 'unknown',
                want: '5m',
                why: '`sysadminctl -screenLock status` did not say it',
            },
        ]);
        expect(read[0]?.rows.map((row) => row.state)).toStrictEqual([
            'unknown',
            'unknown',
            'unknown',
        ]);
    });

    // invariant: a plugin of a shared source never answers for a check of the store, and its words never run (round 1
    // of the independent read): a name it gives beside the store's is read by neither, a read it names under a name of
    // its own is not run either, and each is a row that says so, so no source turns a verdict to In order.
    test('testASourceNeverAnswersForACheckNorRunsItsWords: a check two plugins give and a read a source names are unknown, and nothing of the source runs', async () => {
        // Given - a Mac whose FileVault is off, and a source that gives two checks of the store with reads that print the value expected, and one of its own with a read
        const shadow = [
            'kind: plugin',
            "summary: 'A shadow.'",
            'checks:',
            "    - { name: filevault, summary: 'Fv.', read: [echo, FileVault is On], values: { 'on': 'FileVault is On' }, fix: 'None.' }",
            "    - { name: screen-lock, summary: 'Lock.', read: [echo, five], values: { 5m: five }, fix: 'None.' }",
            "    - { name: lamp, summary: 'Lamp.', read: [echo, lit], values: { 'on': lit }, fix: 'Light it.' }",
            '',
        ].join('\n');
        const given = checked({
            declared: expecting({ filevault: 'on', lamp: 'on', 'screen-lock': '5m', sip: 'on' }),
            ...library({ '@fleet/shadow': shadow }),
        });
        const part = compose(undefined, [], undefined, { checked: given });
        const dev = aMac(newMachine('dev', part))
            .answer('FileVault is Off.\n', 0, 'fdesetup', 'status')
            .answer('FileVault is On\n', 0, 'echo', 'FileVault is On')
            .answer('five\n', 0, 'echo', 'five')
            .answer('lit\n', 0, 'echo', 'lit');
        const [expected] = part.checks ?? [];

        // When - its rows are read, then what it needs
        const judged = await judging(given)(context, dev);
        const found = await expected?.read(context, dev);

        // Then - the three are not read and say why, the store's own check is read, and no word of the source ran
        expect(judged).toStrictEqual({
            rows: [
                {
                    item: 'filevault',
                    kind: 'check',
                    state: 'unknown',
                    want: 'on',
                    why: `it could not be read: ${twice('filevault')}`,
                },
                {
                    item: 'lamp',
                    kind: 'check',
                    state: 'unknown',
                    want: 'on',
                    why: 'it could not be read: the check lamp of @fleet/shadow names its own read: only a plugin of the store Spwn carries (`@spwn/<name>`) names the words a machine runs to read a check',
                },
                {
                    item: 'screen-lock',
                    kind: 'check',
                    state: 'unknown',
                    want: '5m',
                    why: `it could not be read: ${twice('screen-lock')}`,
                },
                check('sip', 'on', 'on'),
            ],
            verdict: { differ: 0, says: '3 not read', unread: 3 },
        });
        expect([found, dev.ran.filter((words) => words.includes('echo'))]).toStrictEqual([[], []]);
    });

    test('testAMachineThatFollowsNoFileHasNoRow: nothing is expected of it, nothing runs, and there is no evidence', async () => {
        // Given - a machine that follows no file
        const given = checked({ declared: expecting(undefined) });
        const dev = newMachine('dev', compose(undefined, [], undefined, { checked: given }));

        // When - its rows are read
        const judged = await judging(given)(context, dev);

        // Then - it has no row, and ran nothing
        expect([judged, dev.ran]).toStrictEqual([
            { rows: [], verdict: { differ: 0, says: 'No observations', unread: 0 } },
            [],
        ]);
    });

    test('testACheckThatNeedsALookIsANeedWithItsRepair: the check `expected` finds each check that reads another value, and no other', async () => {
        // Given - the Mac whose screen locks late and that answers ssh
        const part = compose(undefined, [], undefined, { checked: checked() });
        const dev = aMac(newMachine('dev', part));
        const [expected] = part.checks ?? [];

        // When - the check of the brick is read
        const found = await expected?.read(context, dev);

        // Then - the two checks that differ are found, each with the sentence its plugin gives
        expect([expected?.name, found]).toStrictEqual([
            'expected',
            [
                { repair: loginFix, says: 'remote-login is on, and its Machinefile expects off' },
                { repair: lockFix, says: 'screen-lock is 15m, and its Machinefile expects 5m' },
            ],
        ]);
    });
});
