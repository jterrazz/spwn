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

describe('releases', () => {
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

    test('the ledger names each release once, stamps each once, and gives every release after the first its step', () => {
        // Given - the ledger of the program
        const names = releases.map((one) => one.release);
        const stamps = releases.map((one) => one.stamp);

        // Then - no name or stamp twice, every stamp a whole number of a memory, and a step on every entry but zero
        expect(new Set(names).size).toBe(releases.length);
        expect(new Set(stamps).size).toBe(releases.length);
        expect(stamps.every((one) => Number.isInteger(one) && one > 0 && one < 2 ** 31)).toBe(true);
        expect(releases.map((one, at) => (one.step === undefined) === (at === 0))).toStrictEqual(
            releases.map(() => true),
        );
        expect(releases[0]).toStrictEqual({ release: 'switch', stamp: 379_964_600 });
    });
});
