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

// invariant: these shapes are on people's Macs. A new release goes after them; none of them is ever restamped, moved,
// repeated or taken out, or a memory already stamped by one finds no way forward.
const shipped: readonly Pick<Release, 'release' | 'stamp'>[] = [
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
    { release: '0.22', stamp: 1_360_847_454 },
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
    // Given - the release history already present on users' computers
    const next: Release = { release: '0.26', stamp: 12, step: second };
    const [first, other, ...rest] = releases;
    if (first === undefined || other === undefined) {
        throw new Error('the ledger holds no release');
    }

    // Then - only an unchanged history or a distinct release appended at the end is accepted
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

function forward() {
    // Given - the list of database versions available at each release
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

    // Then - every earlier version has a migration path and every stamp fits SQLite
    expect(migrations).toStrictEqual(releases.slice(1).map(() => true));
    expect(releases.every((one) => one.stamp > 0 && one.stamp < 2 ** 31)).toBe(true);
}

describe('releases', () => {
    test(
        'a new release is added after the ones that shipped, which are never restamped, moved, repeated or taken out',
        frozen,
    );

    test('every shape of the ledger is brought forward to each one after it', forward);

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

    // invariant: a memory whose stamp the ledger does not hold is never brought forward: the head's stamp is opened, a
    // file that holds nothing is made, and a memory of any other stamp, a formed one too, is refused with no step owed.
    test.each([458_718_312, 108_223_761, 379_964_600, 7])(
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
