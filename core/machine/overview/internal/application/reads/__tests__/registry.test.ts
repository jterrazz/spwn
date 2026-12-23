import type { Check } from '../../../../../../plugin/manifest.ts';
import { askedOf, judge } from '../../check.ts';
import { readings } from '../registry.ts';

const at = new Date('2026-12-15T12:00:00Z');

// value: a check that names no read, which this build reads by its name.
function named(name: string): Check {
    return { fix: `Repair ${name}.`, name, summary: 'A check.' };
}

function ran(output: string, exit = 0): { readonly output: string; readonly exit: number } {
    return { exit, output };
}

describe('registry', () => {
    test.each<[string, string, readonly (readonly [string, number])[], (string | undefined)[]]>([
        [
            'screen-lock',
            '5m',
            [
                ['screenLock delay is immediate', 0],
                ['Battery Power:', 0],
                [' displaysleep 10', 0],
            ],
            ['needs a look', '10m'],
        ],
        [
            'screen-lock',
            '5m',
            [
                ['screenLock delay is immediate', 0],
                ['Battery Power:', 0],
                [' displaysleep 0', 0],
            ],
            ['needs a look', 'off'],
        ],
        [
            'screen-lock',
            '5m',
            [
                ['screenLock delay is immediate', 0],
                ['Battery Power:', 0],
                ['', 1],
            ],
            ['unknown', undefined],
        ],
        [
            'screen-lock',
            '5m',
            [
                ['screenLock delay is 60 seconds', 0],
                ['Battery Power:', 0],
                [' displaysleep 4', 0],
            ],
            ['as expected', '5m'],
        ],
        [
            'screen-lock',
            '5m',
            [
                ['screenLock delay is immediate', 0],
                ['AC Power:', 0],
                [' displaysleep 10', 0],
            ],
            ['as expected', 'immediate'],
        ],
        [
            'time-machine',
            'within-7-days',
            [
                ['Failed to find any backups found for current machine, error: (null)', 1],
                ['Name : HarbourDisk\nKind : Local\nMount Point : /Volumes/HarbourDisk', 0],
            ],
            ['needs a look', 'no backup yet'],
        ],
        [
            'time-machine',
            'within-7-days',
            [['2026-12-08T13:00:00+0200', 0]],
            ['needs a look', '2026-12-08T11:00:00.000Z'],
        ],
        [
            'time-machine',
            'within-7-days',
            [['2026-12-08T11:00:00-0200', 0]],
            ['as expected', '2026-12-08T13:00:00.000Z'],
        ],
        [
            'screen-lock',
            '5m',
            [
                ['screenLock delay is 300 seconds', 0],
                ['AC Power:', 0],
            ],
            ['as expected', '5m'],
        ],
        [
            'screen-lock',
            '5m',
            [
                ['screenLock delay is immediate', 0],
                ['AC Power:', 0],
            ],
            ['as expected', 'immediate'],
        ],
        [
            'screen-lock',
            '5m',
            [
                ['screenLock delay is 900 seconds', 0],
                ['AC Power:', 0],
            ],
            ['needs a look', '15m'],
        ],
        [
            'screen-lock',
            '90s',
            [
                ['screenLock delay is 90 seconds', 0],
                ['AC Power:', 0],
            ],
            ['as expected', '90s'],
        ],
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
        const answers = [ran('2026-12-12T12:00:00+0000\n'), ran('')];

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

        // Then - each is a reader of the system, and the shell, named from the root and never the one the PATH finds first, runs only reads
        expect(listed).toStrictEqual([
            '/bin/sh',
            '/usr/libexec/ApplicationFirewall/socketfilterfw',
            'fdesetup',
            'launchctl',
            'plutil',
            'pmset',
            'sysadminctl',
            'systemsetup',
            'tmutil',
        ]);
        expect(askedOf(named('time-machine'))?.asks[0]?.[2]).toContain('/bin/date -j -f');
        expect(askedOf(named('ssh-key'))?.asks).toStrictEqual([
            [
                '/bin/sh',
                '-c',
                'test -f "$HOME/$1" && echo present || echo absent',
                'sh',
                '.ssh/id_ed25519',
            ],
        ]);
        expect(askedOf(named('disk-used'))?.asks).toStrictEqual([
            ['/bin/sh', '-c', 'df -P "$HOME"'],
        ]);
    });
});
