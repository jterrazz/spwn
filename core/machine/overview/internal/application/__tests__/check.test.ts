import type { Check } from '../../../../../plugin/manifest.ts';
import { askedOf, judge, refusalOf } from '../check.ts';
import { readings } from '../reads/registry.ts';

const at = new Date('2026-12-15T12:00:00Z');

const filevault: Check = {
    fix: 'Turn FileVault on.',
    name: 'filevault',
    read: ['fdesetup', 'status'],
    summary: 'Whether FileVault encrypts the disk.',
    values: { on: 'FileVault is On', off: 'FileVault is Off' },
};

// value: a check that names no read, which this build reads by its name.
function named(name: string): Check {
    return { fix: `Repair ${name}.`, name, summary: 'A check.' };
}

function ran(output: string, exit = 0): { readonly output: string; readonly exit: number } {
    return { exit, output };
}

const head = { item: 'filevault', kind: 'check', want: 'on' };

// value: a part of a date, written on two digits.
function two(part: number): string {
    return String(part).padStart(2, '0');
}

describe('check', () => {
    test.each([
        ['FileVault is On.\n', 0, { ...head, have: 'on', state: 'as expected' }],
        [
            'FileVault is Off.\n',
            0,
            { ...head, fix: 'Turn FileVault on.', have: 'off', state: 'needs a look' },
        ],
        [
            'FileVault is Off.\n',
            1,
            { ...head, fix: 'Turn FileVault on.', have: 'off', state: 'needs a look' },
        ],
        ['', 127, { ...head, state: 'unknown', why: '`fdesetup status` did not say it' }],
    ])('testACheckThatNamesItsReadIsReadByTheTextOfItsValues: %j exit %i', (output, exit, row) => {
        // Given - what the machine answered the read

        // When - the check is judged against the value expected
        const judged = judge(filevault, 'on', [ran(output, exit)], at);

        // Then - the value read is the one whose text was printed, and nothing printed is not read
        expect(judged).toStrictEqual(row);
    });

    test.each([
        ['filevault', 'on', filevault, ''],
        [
            'filevault',
            'yes',
            filevault,
            'the check filevault never answers yes: write one of on, off',
        ],
        ['firewall', 'on', undefined, 'no plugin of the Library gives the check firewall'],
        [
            'lights',
            'on',
            named('lights'),
            'the check lights names no read, and this build holds none under that name',
        ],
        ['screen-lock', '5m', named('screen-lock'), ''],
        [
            'screen-lock',
            'soon',
            named('screen-lock'),
            'the check screen-lock never answers soon: write `off`, `immediate`, or a delay as `5m` or `90s`',
        ],
        [
            'time-machine',
            'weekly',
            named('time-machine'),
            'the check time-machine never answers weekly: write a number of days, as `within-7-days`',
        ],
        [
            'disk-used',
            'under-100',
            named('disk-used'),
            'the check disk-used never answers under-100: write a share of the disk, as `under-80`',
        ],
        [
            'pending-updates',
            '2',
            named('pending-updates'),
            'the check pending-updates never answers 2: write one of none',
        ],
    ])('testAFileExpectsOnlyWhatACheckAnswers: %s %s', (name, want, given, refused) => {
        // Given - a check as a plugin gives it, or none

        // When - a file expects a value of it
        const said = refusalOf(name, want, given);

        // Then - it is refused unless the check reads and answers that value
        expect(said).toBe(refused);
    });

    test.each<[string, string, readonly (readonly [string, number])[], (string | undefined)[]]>([
        ['screen-lock', '5m', [['screenLock delay is 300 seconds', 0]], ['as expected', '5m']],
        ['screen-lock', '5m', [['screenLock delay is immediate', 0]], ['as expected', 'immediate']],
        ['screen-lock', '5m', [['screenLock delay is 900 seconds', 0]], ['needs a look', '15m']],
        ['screen-lock', '90s', [['screenLock delay is 90 seconds', 0]], ['as expected', '90s']],
        ['screen-lock', '5m', [['screenLock is off', 0]], ['needs a look', 'off']],
        ['screen-lock', '5m', [['', 127]], ['unknown', undefined]],
        ['automatic-updates', 'on', [['true\n', 0]], ['as expected', 'on']],
        ['automatic-updates', 'on', [['false\n', 0]], ['needs a look', 'off']],
        ['automatic-updates', 'on', [['0\n', 0]], ['needs a look', 'off']],
        [
            'automatic-updates',
            'on',
            [
                [
                    'Could not extract value, error: No value at that key path or invalid key path: CriticalUpdateInstall',
                    1,
                ],
            ],
            ['as expected', 'on'],
        ],
        ['automatic-updates', 'on', [['', 127]], ['unknown', undefined]],
        [
            'remote-login',
            'off',
            [
                ['Remote Login: Off', 0],
                ['', 0],
            ],
            ['as expected', 'off'],
        ],
        [
            'remote-login',
            'off',
            [
                ['Remote Login: On', 0],
                ['', 0],
            ],
            ['needs a look', 'on'],
        ],
        [
            'remote-login',
            'off',
            [
                ['You need administrator access to run this tool', 0],
                ['\t"com.openssh.sshd" => enabled\n', 0],
            ],
            ['needs a look', 'on'],
        ],
        [
            'remote-login',
            'off',
            [
                ['You need administrator access to run this tool', 0],
                ['\t"com.openssh.sshd" => disabled\n', 0],
            ],
            ['as expected', 'off'],
        ],
        [
            'remote-login',
            'on',
            [
                ['You need administrator access to run this tool', 0],
                ['\t"com.apple.screensharing" => disabled\n', 0],
            ],
            ['needs a look', 'off'],
        ],
        [
            'remote-login',
            'off',
            [
                ['', 127],
                ['', 127],
            ],
            ['unknown', undefined],
        ],
        [
            'pending-updates',
            'none',
            [
                ['2026-12-14T03:00:00Z\n', 0],
                ['0\n', 0],
            ],
            ['as expected', 'none'],
        ],
        [
            'pending-updates',
            'none',
            [
                ['2026-12-14T03:00:00Z\n', 0],
                ['2\n', 0],
            ],
            ['needs a look', '2'],
        ],
        [
            'pending-updates',
            'none',
            [
                ['2026-12-01T03:00:00Z\n', 0],
                ['0\n', 0],
            ],
            ['unknown', undefined],
        ],
        [
            'pending-updates',
            'none',
            [
                ['', 1],
                ['0\n', 0],
            ],
            ['unknown', undefined],
        ],
        ['ssh-key', 'present', [['present\n', 0]], ['as expected', 'present']],
        ['ssh-key', 'present', [['absent\n', 0]], ['needs a look', 'absent']],
        ['ssh-key', 'present', [['', 127]], ['unknown', undefined]],
        [
            'disk-used',
            'under-80',
            [
                [
                    'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/vda1 75000000 47000000 28000000 63% /\n',
                    0,
                ],
            ],
            ['as expected', '63%'],
        ],
        [
            'disk-used',
            'under-80',
            [
                [
                    'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/vda1 75000000 60000000 15000000 80% /\n',
                    0,
                ],
            ],
            ['needs a look', '80%'],
        ],
        ['disk-used', 'under-80', [['df: no such file', 1]], ['unknown', undefined]],
        [
            'time-machine',
            'within-7-days',
            [
                ['', 1],
                ['No destinations configured', 0],
            ],
            ['needs a look', 'never'],
        ],
        [
            'time-machine',
            'within-7-days',
            [
                ['', 127],
                ['', 127],
            ],
            ['unknown', undefined],
        ],
    ])('testACheckThisBuildReads: %s expects %s of %j', (name, want, answers, said) => {
        // Given - what the machine answered each read of the check
        const answered = answers.map(([output, exit]) => ran(output, exit));

        // When - it is judged
        const judged = judge(named(name), want, answered, at);

        // Then - it reads the value the tool said, and nothing when the tool said none
        expect([judged.state, judged.have]).toStrictEqual(said);
    });

    test('testTheLastBackupIsReadFromItsNameAndHeldToTheDaysExpected: a backup of three days is within seven, and not within two', () => {
        // Given - a Mac whose last backup is named for three days before the read, in the computer's own time
        const taken = new Date(at.getTime() - 3 * 86_400_000);
        const stamp = `${taken.getFullYear()}-${two(taken.getMonth() + 1)}-${two(taken.getDate())}-${two(taken.getHours())}${two(taken.getMinutes())}${two(taken.getSeconds())}`;
        const answers = [ran(`/Volumes/Backup/Backups.backupdb/mini/${stamp}.backup\n`), ran('')];

        // When - it is held to seven days, then to two
        const states = ['within-7-days', 'within-2-days'].map(
            (want) => judge(named('time-machine'), want, answers, at).state,
        );

        // Then - it is as expected within seven, and needs a look within two
        expect(states).toStrictEqual(['as expected', 'needs a look']);
    });

    test('testEveryReadOfThisBuildIsAProgramAndItsArgumentsAndNeverWrites: no read names a program that sets', () => {
        // Given - every read this build holds
        const programs = [...readings.values()].flatMap((one) =>
            one.asks.map(([program]) => program),
        );

        // When - the programs they run are listed
        const listed = [...new Set(programs)].toSorted((a, b) => (a ?? '').localeCompare(b ?? ''));

        // Then - each is a reader of the system, and the shell runs only a test and a listing
        expect(listed).toStrictEqual([
            'launchctl',
            'plutil',
            'sh',
            'sysadminctl',
            'systemsetup',
            'tmutil',
        ]);
        expect(askedOf(named('ssh-key'))?.asks).toStrictEqual([
            ['sh', '-c', 'test -f "$HOME/.ssh/id_ed25519" && echo present || echo absent'],
        ]);
    });
});
