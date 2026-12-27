import type { Check } from '../../../../../plugin/manifest.ts';
import { askedOf, givenBy, judge, refusalOf } from '../check.ts';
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

describe('check', () => {
    // invariant: nothing shadows a check and no file replaces a read (round 1 of the independent read): a name two
    // plugins give is refused with both named, whatever their sources and their order; a `read` a plugin names is
    // taken only from the store the program carries, and never under a name this build reads itself.
    test.each<readonly [string, readonly (readonly [string, Check])[], string | undefined]>([
        [
            'one plugin of the store, with no read',
            [['@spwn/screen-lock', named('screen-lock')]],
            '',
        ],
        ['one plugin of the store, with its read', [['@spwn/filevault', filevault]], ''],
        ['one plugin of a source, with no read', [['@fleet/lock', named('screen-lock')]], ''],
        ['no plugin', [], undefined],
        [
            'a source claiming the firewall setting as a check',
            [['@fleet/shadow', named('firewall')]],
            'declare firewall under settings to read its state',
        ],
        [
            'two sources',
            [
                ['@fleet/disk', { ...filevault, values: { on: 'FileVault is' } }],
                ['@spwn/filevault', filevault],
            ],
            "the check filevault is given by @fleet/disk and @spwn/filevault: one plugin of the Library gives a check, and none answers for another's",
        ],
        [
            'two plugins of the store',
            [
                ['@spwn/a', named('screen-lock')],
                ['@spwn/b', named('screen-lock')],
            ],
            "the check screen-lock is given by @spwn/a and @spwn/b: one plugin of the Library gives a check, and none answers for another's",
        ],
        [
            'a source that names a read',
            [['@fleet/disk', filevault]],
            'the check filevault of @fleet/disk names its own read: only a plugin of the store Spwn carries (`@spwn/<name>`) names the words a machine runs to read a check',
        ],
        [
            "a file of the owner's that names a read",
            [['disk', filevault]],
            'the check filevault of disk names its own read: only a plugin of the store Spwn carries (`@spwn/<name>`) names the words a machine runs to read a check',
        ],
        [
            'a read named under a name this build reads',
            [['@spwn/screen-lock', { ...filevault, name: 'screen-lock' }]],
            'the check screen-lock of @spwn/screen-lock names its own read, and this build holds the read of that name: no file replaces it',
        ],
    ])('testACheckIsGivenByOnePluginAndItsReadByTheStoreAlone: %s', (_does, givers, said) => {
        // Given - the plugins of the Library that give one check, each by its Library name
        const [[, first] = []] = givers;
        const name = first?.name ?? 'filevault';
        const given = givers.map(([plugin, check]) => ({ check, plugin }));

        // When - the check to read is asked of them
        let answered: string | undefined;
        try {
            answered = givenBy(name, given) === undefined ? undefined : '';
        } catch (error) {
            answered = error instanceof Error ? error.message : String(error);
        }

        // Then - one giver alone gives it, and a read is the store's or this build's
        expect(answered).toBe(said);
    });

    test('the fix of a check of the store names this program, and the fix of a source is kept as it was written', () => {
        // Given - one check, whose fix shows a command, given by the store and by a person's source
        const check = { ...named('lock'), fix: 'run `spwn machines list`' };

        // Then - only the words the program ships are filled
        expect(
            ['@spwn/lock', '@fleet/lock'].map(
                (plugin) => givenBy('lock', [{ check, plugin }])?.fix,
            ),
        ).toStrictEqual(['run `spwn-next machines list`', 'run `spwn machines list`']);
    });

    test("testAReadThisBuildHoldsIsNeverReplacedByAFile: a check that names a read under such a name is asked by the build's", () => {
        // Given - a check named screen-lock whose file names a read of its own

        // When - it is asked
        const asked = askedOf({ ...filevault, name: 'screen-lock' });

        // Then - the words are this build's, never the file's
        expect(asked?.asks).toStrictEqual(readings.get('screen-lock')?.asks);
    });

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
        ['FileVault is On.', 1, { ...head, state: 'unknown', why: 'fdesetup failed (exit 1)' }],
        ['', 127, { ...head, state: 'unknown', why: 'fdesetup is absent' }],
    ])('testACheckThatNamesItsReadIsReadByTheTextOfItsValues: %j exit %i', (output, exit, row) => {
        // Given - what the machine answered the read

        // When - the check is judged against the value expected
        const judged = judge(filevault, 'on', [ran(output, exit)], at);

        // Then - the value read is the one whose text was printed, and nothing printed is not read
        expect(judged).toStrictEqual(row);
    });

    test('a read a shell runs from a script is never quoted whole', () => {
        // Given - the disk of the home, which this build reads with a script, answered in words it does not know
        const judged = judge(named('disk-used'), '80%', [ran('nothing')], at);

        // Then - the row says the script did not say it, with no word of it
        expect(judged.why).toBe('the script that reads it did not say it');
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
});
