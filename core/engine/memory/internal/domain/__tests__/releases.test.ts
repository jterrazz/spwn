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

    test("the switch's memory is brought to the head with every row as it was, a source that names no clone and an install's record kept whole", () => {
        // Given - the rows of a memory of the switch: a shared source copied by the program, an install, and a machine
        const source = new TextEncoder().encode(
            '{"kind":"source","name":"acme","address":"https://github.com/acme/tools.git","commit":"c"}',
        );
        const rows = new Map([
            ['sources.followed acme', source],
            ['plugins.installs zed', new TextEncoder().encode('{"kind":"install","way":"cask"}')],
            ['machine.machines dev', new TextEncoder().encode('{"kind":"machine"}')],
        ]);
        const written: string[] = [];

        // When - every step from the switch's stamp to formula runs over them
        for (const step of stepsFrom(379_964_600, releases).slice(0, 2)) {
            step({
                all: () => [],
                delete: (store, key) => {
                    written.push(`delete ${store} ${key}`);
                },
                list: (store) =>
                    [...rows]
                        .filter(([at]) => at.startsWith(`${store} `))
                        .map(([at, bytes]) => ({
                            document: bytes,
                            key: at.split(' ')[1] ?? '',
                            store,
                        })),
                put: (store, key) => {
                    written.push(`put ${store} ${key}`);
                },
            });
        }

        // Then - the steps of fleet-source and formula ran, and they wrote and deleted nothing
        expect([stepsFrom(379_964_600, releases).length, written]).toStrictEqual([3, []]);
    });

    test('the step of formula follows fleet-source and rewrites no row: the record of an install only gained the way formula', () => {
        // Given - the ledger after fleet-source
        const after = releases.map((one) => one.release);

        // When - the steps from fleet-source's stamp are read
        const steps = stepsFrom(731_968_855, releases);

        // Then - formula is appended after fleet-source, then forget-on-delete, each with its one step
        expect(after.slice(-3)).toStrictEqual(['fleet-source', 'formula', 'forget-on-delete']);
        expect(steps).toHaveLength(2);
    });

    test('the step of forget-on-delete keys every record about a machine by the creation of the machine that bears its id today, and forgets the records of a machine deleted', () => {
        // Given - a memory of formula: `dev` made at 14:51:31, its install, switch, facts and followed Machinefile,
        // This Mac's history, the records of `old`, deleted, and rows about no machine
        const encoder = new TextEncoder();
        const decoder = new TextDecoder();
        const kept = new Map<string, string>([
            [
                'machine.machines\tdev',
                '{"kind":"machine-record","id":"dev","name":"dev","image":"base","system":"linux","made":"2026-12-07T14:51:31Z"}',
            ],
            [
                'plugins.installs\t@spwn/zed on dev',
                '{"kind":"install","machine":"dev","plugin":"@spwn/zed","way":"cask","names":["zed"],"added":["zed"],"source":"s"}',
            ],
            [
                'plugins.installs\t@spwn/zed on old',
                '{"kind":"install","machine":"old","plugin":"@spwn/zed","way":"cask","names":["zed"],"added":["zed"],"source":"s"}',
            ],
            ['extensions.switches\tdev/ports', '{"kind":"switch","on":false}'],
            ['engine.facts\tdev', '{"kind":"facts","system":"linux"}'],
            ['machinefile.follows\tdev', '{"kind":"history","documents":["{\\"file\\":\\"@fleet/linux-dev\\"}"]}'],
            ['machinefile.follows\told', '{"kind":"history","documents":["{\\"file\\":\\"@fleet/base\\"}"]}'],
            ['awake.lid\tThis Mac', '{"kind":"history","documents":[]}'],
            ['sources.followed\tfleet', '{"kind":"source","name":"fleet"}'],
            ['vault.book\tbook', '{"kind":"vault-book","secrets":[]}'],
        ]);
        const rowOf = (at: string, text: string) => {
            const [store = '', key = ''] = at.split('\t');
            return { document: encoder.encode(text), key, store };
        };
        const rows = {
            all: () => [...kept].toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([at, text]) => rowOf(at, text)),
            delete: (store: string, key: string) => {
                kept.delete(`${store}\t${key}`);
            },
            list: (store: string) =>
                [...kept].filter(([at]) => at.startsWith(`${store}\t`)).map(([at, text]) => rowOf(at, text)),
            put: (store: string, key: string, document: Uint8Array) => {
                kept.set(`${store}\t${key}`, decoder.decode(document));
            },
        };

        // When - the step of forget-on-delete runs over them
        for (const step of stepsFrom(1_238_457_447, releases)) {
            step(rows);
        }

        // Then - `dev`'s records are under its creation, the install naming it too, `old`'s are gone, and the rest stand
        expect([...kept.keys()].toSorted()).toStrictEqual([
            'awake.lid\tthis-mac',
            'engine.facts\tdev@20261207T145131Z',
            'extensions.switches\tdev@20261207T145131Z/ports',
            'machine.machines\tdev',
            'machinefile.follows\tdev@20261207T145131Z',
            'plugins.installs\t@spwn/zed on dev@20261207T145131Z',
            'sources.followed\tfleet',
            'vault.book\tbook',
        ]);
        expect(kept.get('plugins.installs\t@spwn/zed on dev@20261207T145131Z')).toBe(
            '{"kind":"install","machine":"dev@20261207T145131Z","plugin":"@spwn/zed","way":"cask","names":["zed"],"added":["zed"],"source":"s"}',
        );
        expect(kept.get('machinefile.follows\tdev@20261207T145131Z')).toBe(
            '{"kind":"history","documents":["{\\"file\\":\\"@fleet/linux-dev\\"}"]}',
        );
    });
});
