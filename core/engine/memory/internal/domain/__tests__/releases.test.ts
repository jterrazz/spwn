import { released, releases, stepsFrom, verdict } from '../releases.ts';
import type { Release, Step } from '../releases.ts';

const second: Step = () => undefined;
const third: Step = () => undefined;

// value: a ledger of three releases, A, B and C, stamped 1, 2 and 3.
const ledger: readonly Release[] = [
    { release: 'a', stamp: 1 },
    { release: 'b', stamp: 2, step: second },
    { release: 'c', stamp: 3, step: third },
];

const formed = (number: number) => ({ formed: true, number, objects: 1 });

// invariant: these entries are on people's Macs. A new release goes after them; none of them is ever restamped, moved,
// repeated or taken out, or a memory already stamped by one finds no way forward.
const shipped: readonly Pick<Release, 'release' | 'stamp'>[] = [
    { release: '0.1', stamp: 458_718_312 },
    { release: '0.2', stamp: 200_704_365 },
    { release: '0.3', stamp: 484_085_861 },
    { release: '0.4', stamp: 157_050_867 },
    { release: '0.5', stamp: 1_405_154_838 },
    { release: '0.6', stamp: 220_679_002 },
    { release: '0.7', stamp: 303_869_782 },
    { release: '0.8', stamp: 108_223_761 },
    { release: '0.9', stamp: 74_867_634 },
    { release: '0.10', stamp: 1_154_421_698 },
    { release: '0.11', stamp: 1_490_653_364 },
    { release: '0.12', stamp: 1_187_370_051 },
    { release: '0.13', stamp: 86_499_533 },
    { release: '0.14', stamp: 1_642_673_982 },
    { release: '0.15', stamp: 1_051_441_738 },
    { release: '0.16', stamp: 1_134_116_455 },
    { release: '0.17', stamp: 1_150_430_136 },
    { release: '0.18', stamp: 331_280_282 },
    { release: '0.19', stamp: 687_669_638 },
    { release: '0.20', stamp: 328_313_342 },
    { release: '0.21', stamp: 1_101_045_583 },
];

// value: whether a ledger only adds after what shipped: the same entries first, and no name or stamp said twice, so a
// return to an earlier shape is refused as well.
function appended(over: readonly Release[]): boolean {
    const distinct = (['release', 'stamp'] as const).every(
        (field) => new Set(over.map((one) => one[field])).size === over.length,
    );
    return (
        distinct &&
        shipped.every(
            ({ release, stamp }, at) => over[at]?.release === release && over[at].stamp === stamp,
        )
    );
}

function frozen(): void {
    const next: Release = { release: '0.22', stamp: 12, step: second };
    const [first, other, ...rest] = releases;
    if (first === undefined || other === undefined) {
        throw new Error('the ledger holds no release');
    }
    expect([releases, [...releases, next]].map(appended)).toStrictEqual([true, true]);
    expect(
        [
            [first, { ...other, stamp: 12 }, ...rest],
            [other, first, ...rest],
            [first, ...rest],
            [first, next, other, ...rest],
            [...releases, first],
            [...releases, { ...next, stamp: first.stamp }],
        ].map(appended),
    ).toStrictEqual([false, false, false, false, false, false]);
}

function upgradeJournal(): void {
    expect(releases[1]?.step).toBeTypeOf('function');
    expect(verdict(formed(458_718_312), 200_704_365, releases.slice(0, 2))).toBe('migrated');
    expect([
        typeof releases[4]?.step,
        verdict(formed(458_718_312), 1_405_154_838, releases.slice(0, 5)),
        verdict(formed(200_704_365), 1_405_154_838, releases.slice(0, 5)),
    ]).toStrictEqual(['function', 'migrated', 'migrated']);
    expect(releases.every((one) => one.stamp > 0 && one.stamp < 2 ** 31)).toBe(true);
}

function completion() {
    const opened = [458_718_312, 200_704_365, 1_405_154_838].map((stamp) =>
        verdict(formed(stamp), 220_679_002, releases.slice(0, 6)),
    );
    expect(releases[6]?.step).toBeTypeOf('function');
    expect(
        [458_718_312, 200_704_365, 1_405_154_838, 220_679_002].map((stamp) =>
            verdict(formed(stamp), 303_869_782, releases.slice(0, 7)),
        ),
    ).toStrictEqual(['migrated', 'migrated', 'migrated', 'migrated']);
    expect(releases[5]?.step).toBeTypeOf('function');
    expect(opened).toStrictEqual(['migrated', 'migrated', 'migrated']);
}

function integrated() {
    expect(verdict(formed(200_704_365), 484_085_861, releases.slice(0, 3))).toBe('migrated');
    const migrations = releases.slice(1).map((next, index) => {
        const previous = releases.slice(0, index + 1);
        const ledgerAtRelease = releases.slice(0, index + 2);
        return (
            typeof next.step === 'function' &&
            previous.every(
                (one) => verdict(formed(one.stamp), next.stamp, ledgerAtRelease) === 'migrated',
            )
        );
    });
    expect(migrations).toStrictEqual([
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
    ]);
}

function upgradeAddresses(): void {
    expect(releases[3]?.step).toBeTypeOf('function');
    expect(verdict(formed(484_085_861), 157_050_867, releases.slice(0, 4))).toBe('migrated');
}

describe('releases', () => {
    test(
        'a new release is added after the ones that shipped, which are never restamped, moved, repeated or taken out',
        frozen,
    );

    test('adding device addresses preserves the previous release', upgradeAddresses);

    test(
        'every earlier shape migrates to each subsequent head including levels and upkeep',
        integrated,
    );

    test('each previous memory opens without inventing a completion date', completion);

    test('the verdict: open the build stamp, make an empty file, bring an earlier release forward, refuse the rest', () => {
        // Given - memories of each kind, judged by the last release and by a build of development

        // When - each is judged
        const byTheHead = [
            verdict(formed(3), 3, ledger),
            verdict({ formed: false, number: 0, objects: 0 }, 3, ledger),
            verdict(formed(1), 3, ledger),
            verdict(formed(2), 3, ledger),
            verdict(formed(9), 3, ledger),
            verdict(formed(0), 3, ledger),
            verdict({ formed: false, number: 1, objects: 2 }, 3, ledger),
        ];
        const byDevelopment = [
            verdict(formed(7), 7, ledger),
            verdict(formed(1), 7, ledger),
            verdict(formed(3), 7, ledger),
        ];
        const byAnEarlierRelease = [verdict(formed(3), 2, ledger), verdict(formed(1), 2, ledger)];

        // Then - the head brings A and B forward and refuses a later, unknown or foreign memory; no other build migrates
        expect(byTheHead).toStrictEqual([
            'opened',
            'made',
            'migrated',
            'migrated',
            'refused',
            'refused',
            'refused',
        ]);
        expect(byDevelopment).toStrictEqual(['opened', 'refused', 'refused']);
        expect(byAnEarlierRelease).toStrictEqual(['refused', 'refused']);
    });

    test('the steps owed run from the release after the memory to the head, in order', () => {
        // Given - the ledger

        // When - the steps owed from each stamp are listed
        const owed = [
            stepsFrom(1, ledger),
            stepsFrom(2, ledger),
            stepsFrom(3, ledger),
            stepsFrom(9, ledger),
        ];

        // Then - A owes B then C, B owes C, the head and an unknown stamp owe nothing
        expect(owed).toStrictEqual([[second, third], [third], [], []]);
    });

    test('a build is released only when its stamp is the head of the ledger', () => {
        // Given - the ledger

        // When - the head, an earlier release and a moved shape are checked
        const said = [released(3, ledger), released(2, ledger), released(4, ledger)];

        // Then - only the head is released, and the others name the release to append
        expect(said[0]).toBe('');
        expect(said.slice(1).every((one) => one.includes('append a release'))).toBe(true);
    });

    test('the journal adds an optional field without rewriting earlier lines', upgradeJournal);

    // invariant: under a ledger of one release no memory is brought forward: the head's stamp is opened, a file that
    // holds nothing is made, and a memory of any other stamp, a formed one too, is refused with no step owed.
    test.each([
        379_964_600, 731_968_855, 1_238_457_447, 1_665_863_805, 440_048_404, 1_300_219_708, 7,
    ])(
        'under the ledger of the program a memory stamped %i is refused, and no step is owed it',
        (other) => {
            // Given - the head of the ledger, and a memory of another stamp over the table of rows alone
            const head = releases.at(-1)?.stamp ?? 0;

            // When - the head's own memory, an empty file and the other memory are judged by the head
            const judged = [
                verdict(formed(head), head, releases),
                verdict({ formed: false, number: 0, objects: 0 }, head, releases),
                verdict(formed(other), head, releases),
            ];

            // Then - the two first are opened and made, the other is refused, and nothing is owed from either stamp
            expect(judged).toStrictEqual(['opened', 'made', 'refused']);
            expect([stepsFrom(other, releases), stepsFrom(head, releases)]).toStrictEqual([[], []]);
        },
    );
});
