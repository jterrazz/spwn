import type { Row } from '../../../../../kernel/record/record.ts';
import { released, releases, stepsFrom, verdict } from '../releases.ts';
import type { Release, Rows, Step } from '../releases.ts';

const second: Step = () => undefined;
const third: Step = () => undefined;

// value: a ledger of three releases, A, B and C, stamped 1, 2 and 3.
const ledger: readonly Release[] = [
    { release: 'a', stamp: 1 },
    { release: 'b', stamp: 2, step: second },
    { release: 'c', stamp: 3, step: third },
];

const formed = (number: number) => ({ formed: true, number, objects: 1 });

// value: a memory of formula shaped like the owner's, `<store>\t<key>` to its document: `dev` made at 14:51:31, `lab`
// renamed `work`, `ci` named `lab`, `new` renamed `old`, the records of `old`, deleted, This Mac's history, and rows
// about no machine.
const formulaMemory: readonly (readonly [string, string])[] = [
    [
        'machine.machines\tdev',
        '{"kind":"machine-record","id":"dev","name":"dev","image":"base","system":"linux","made":"2026-12-07T14:51:31Z"}',
    ],
    [
        'machine.machines\tlab',
        '{"kind":"machine-record","id":"lab","name":"work","image":"base","system":"linux","made":"2026-12-01T08:00:00Z"}',
    ],
    [
        'machine.machines\tci',
        '{"kind":"machine-record","id":"ci","name":"lab","image":"base","system":"linux","made":"2026-12-02T08:00:00Z"}',
    ],
    [
        'machine.machines\tnew',
        '{"kind":"machine-record","id":"new","name":"old","image":"base","system":"linux","made":"2026-12-05T10:00:00Z"}',
    ],
    [
        'plugins.installs\t@spwn/zed on dev',
        '{"kind":"install","machine":"dev","plugin":"@spwn/zed","way":"cask","names":["zed"],"added":["zed"],"source":"s"}',
    ],
    [
        'plugins.installs\t@spwn/zed on old',
        '{"kind":"install","machine":"old","plugin":"@spwn/zed","way":"cask","names":["zed"],"added":["zed"],"source":"s"}',
    ],
    [
        'plugins.installs\t@spwn/zed on lab',
        '{"kind":"install","machine":"lab","plugin":"@spwn/zed","way":"cask","names":["zed"],"added":["zed"],"source":"s"}',
    ],
    ['extensions.switches\tdev/ports', '{"kind":"switch","on":false}'],
    ['extensions.switches\told/ports', '{"kind":"switch","on":true}'],
    ['engine.facts\tdev', '{"kind":"facts","system":"linux"}'],
    ['engine.facts\tlab', '{"kind":"facts","system":"linux"}'],
    ['engine.facts\told', '{"kind":"facts","system":"macos"}'],
    [
        'machinefile.follows\tdev',
        String.raw`{"kind":"history","documents":["{\"file\":\"@fleet/linux-dev\"}"]}`,
    ],
    [
        'machinefile.follows\told',
        String.raw`{"kind":"history","documents":["{\"file\":\"@fleet/base\"}"]}`,
    ],
    ['awake.lid\tThis Mac', '{"kind":"history","documents":[]}'],
    ['sources.followed\tfleet', '{"kind":"source","name":"fleet"}'],
    ['vault.book\tbook', '{"kind":"vault-book","secrets":[]}'],
];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function rowOf(at: string, text: string): Row {
    const [store = '', key = ''] = at.split('\t');
    return { document: encoder.encode(text), key, store };
}

// value: the rows a step rewrites, over a map of `<store>\t<key>` to its document, which each write changes.
function rowsOver(kept: Map<string, string>): Rows {
    return {
        all: () =>
            [...kept].toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([at, text]) => rowOf(at, text)),
        delete: (store, key) => {
            kept.delete(`${store}\t${key}`);
        },
        list: (store) =>
            [...kept]
                .filter(([at]) => at.startsWith(`${store}\t`))
                .map(([at, text]) => rowOf(at, text)),
        put: (store, key, document) => {
            kept.set(`${store}\t${key}`, decoder.decode(document));
        },
    };
}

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
        expect([stepsFrom(379_964_600, releases).length, written]).toStrictEqual([6, []]);
    });

    test('the step of bench-nat follows forget-on-delete and rewrites no row: a machine record that says no network reads bridged as it is', () => {
        // Given - the rows of a memory of forget-on-delete: a machine made bridged, which its record says nothing of
        const machine = new TextEncoder().encode(
            '{"kind":"machine-record","id":"development-macos","name":"development-macos","image":"macos-xcode","system":"macos","made":"2026-12-07T10:00:00Z"}',
        );
        const written: string[] = [];
        const listed: string[] = [];

        // When - the step of bench-nat, which follows forget-on-delete, runs over them
        const steps = stepsFrom(1_665_863_805, releases).slice(0, 1);
        for (const step of steps) {
            step({
                all: () => [],
                delete: (store, key) => {
                    written.push(`delete ${store} ${key}`);
                },
                list: (store) => {
                    listed.push(store);
                    return store === 'machine.machines'
                        ? [{ document: machine, key: 'development-macos', store }]
                        : [];
                },
                put: (store, key) => {
                    written.push(`put ${store} ${key}`);
                },
            });
        }

        // Then - bench-nat follows forget-on-delete, its one step read the machines and wrote and deleted nothing
        expect([
            releases.map((one) => one.release).at(-3),
            steps.length,
            listed,
            written,
        ]).toStrictEqual(['bench-nat', 1, ['machine.machines'], []]);
    });

    test('the step of formula follows fleet-source and rewrites no row: the record of an install only gained the way formula', () => {
        // Given - the ledger after fleet-source
        const after = releases.map((one) => one.release);

        // When - the steps from fleet-source's stamp are read
        const steps = stepsFrom(731_968_855, releases);

        // Then - formula is appended after fleet-source, then forget-on-delete, bench-nat, setup-l1 and unpin, each with its step
        expect(after.slice(-6)).toStrictEqual([
            'fleet-source',
            'formula',
            'forget-on-delete',
            'bench-nat',
            'setup-l1',
            'unpin',
        ]);
        expect(steps).toHaveLength(5);
    });

    // invariant: the step of unpin writes a record that held the sum of its script's body again without it, every other
    // field as it was, and rewrites no other record.
    test('the step of unpin is the head: a record that held the sum of a body no longer says it, and every other record is left as it is', () => {
        // Given - the rows of a memory of setup-l1: a record of a fetched script, and one of a cask
        const bytes = new TextEncoder();
        const rows = new Map([
            [
                'bun on dev@1',
                bytes.encode(
                    '{"kind":"install","machine":"dev@1","plugin":"bun","way":"script","names":["bun"],"added":["bun"],"source":"s","body":"sha256:b","begun":true}',
                ),
            ],
            [
                'zed on dev@1',
                bytes.encode(
                    '{"kind":"install","machine":"dev@1","plugin":"zed","way":"cask","names":["zed"],"added":["zed"],"source":"s"}',
                ),
            ],
        ]);
        const written: string[] = [];

        // When - every step from setup-l1's stamp runs over them
        const steps = stepsFrom(1_300_219_708, releases);
        for (const step of steps) {
            step({
                all: () => [],
                delete: (store, key) => {
                    written.push(`delete ${store} ${key}`);
                },
                list: (store) =>
                    store === 'plugins.installs'
                        ? [...rows].map(([key, document]) => ({ document, key, store }))
                        : [],
                put: (store, key, document) => {
                    written.push(`put ${store} ${key} ${new TextDecoder().decode(document)}`);
                },
            });
        }

        // Then - unpin is the head, and its one step rewrote the script's record alone, its sum gone
        expect([releases.at(-1)?.release, steps.length, written]).toStrictEqual([
            'unpin',
            1,
            [
                'put plugins.installs bun on dev@1 {"kind":"install","machine":"dev@1","plugin":"bun","way":"script","names":["bun"],"added":["bun"],"source":"s","begun":true}',
            ],
        ]);
    });

    // invariant: the step of setup-l1 renames the way of a record of Homebrew's formulae to `brew`, the key of its
    // manager, every other field as it was, and rewrites no other record, so an item stays with what installed it.
    test('the step of setup-l1 follows bench-nat: a record of a formula now says brew, and every other record is left as it is', () => {
        // Given - the rows of a memory of bench-nat: a formula's record and a cask's
        const bytes = new TextEncoder();
        const rows = new Map([
            [
                'jq on dev@1',
                bytes.encode(
                    '{"kind":"install","machine":"dev@1","plugin":"jq","way":"formula","names":["jq"],"added":["jq"],"source":"s"}',
                ),
            ],
            [
                'zed on dev@1',
                bytes.encode(
                    '{"kind":"install","machine":"dev@1","plugin":"zed","way":"cask","names":["zed"],"added":["zed"],"source":"s"}',
                ),
            ],
        ]);
        const written: string[] = [];

        // When - every step from bench-nat's stamp runs over them
        const steps = stepsFrom(440_048_404, releases);
        for (const step of steps) {
            step({
                all: () => [],
                delete: (store, key) => {
                    written.push(`delete ${store} ${key}`);
                },
                list: (store) =>
                    store === 'plugins.installs'
                        ? [...rows].map(([key, document]) => ({ document, key, store }))
                        : [],
                put: (store, key, document) => {
                    written.push(`put ${store} ${key} ${new TextDecoder().decode(document)}`);
                },
            });
        }

        // Then - setup-l1 and unpin ran, and the formula's record alone was rewritten, its way now brew
        expect([releases.at(-2)?.release, steps.length, written]).toStrictEqual([
            'setup-l1',
            2,
            [
                'put plugins.installs jq on dev@1 {"kind":"install","machine":"dev@1","plugin":"jq","way":"brew","names":["jq"],"added":["jq"],"source":"s"}',
            ],
        ]);
    });

    test('the step of forget-on-delete keys every record about a machine by the creation of the machine that bears its id today, and forgets the records of a machine deleted, even where a live machine took its name', () => {
        // Given - a memory shaped like the owner's: `old` deleted, its name taken by `new`, and rows about none
        const kept = new Map(formulaMemory);
        const rows = rowsOver(kept);

        // When - the step of forget-on-delete runs over them
        for (const step of stepsFrom(1_238_457_447, releases)) {
            step(rows);
        }

        // Then - every live machine's records are under its id's creation; `old`'s are forgotten, not inherited by `new`
        expect([...kept.keys()].toSorted()).toStrictEqual([
            'awake.lid\tthis-mac',
            'engine.facts\tdev@20261207T145131Z',
            'engine.facts\tlab@20261201T080000Z',
            'extensions.switches\tdev@20261207T145131Z/ports',
            'machine.machines\tci',
            'machine.machines\tdev',
            'machine.machines\tlab',
            'machine.machines\tnew',
            'machinefile.follows\tdev@20261207T145131Z',
            'plugins.installs\t@spwn/zed on dev@20261207T145131Z',
            'plugins.installs\t@spwn/zed on lab@20261201T080000Z',
            'sources.followed\tfleet',
            'vault.book\tbook',
        ]);
        expect([...kept.keys()].filter((key) => key.includes('new@'))).toStrictEqual([]);
        expect(kept.get('plugins.installs\t@spwn/zed on dev@20261207T145131Z')).toBe(
            '{"kind":"install","machine":"dev@20261207T145131Z","plugin":"@spwn/zed","way":"cask","names":["zed"],"added":["zed"],"source":"s"}',
        );
        expect(kept.get('machinefile.follows\tdev@20261207T145131Z')).toBe(
            String.raw`{"kind":"history","documents":["{\"file\":\"@fleet/linux-dev\"}"]}`,
        );
    });
});
