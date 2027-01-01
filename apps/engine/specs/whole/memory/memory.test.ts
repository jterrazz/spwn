import { constants, Database } from 'bun:sqlite';
import { chmodSync, copyFileSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked } from '../../../__tests__/support/ground.ts';
import {
    answers,
    endedWithin,
    opened,
    placed,
    soon,
    theirs,
    told,
    unmade,
} from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { inventory, moved } from '../__setup__/kept.ts';

afterAll(async () => {
    await unmade();
});

// value: the roots of the system at their defaults under a home.
function defaults(home: string): Readonly<Record<string, string>> {
    return {
        XDG_CACHE_HOME: join(home, '.cache'),
        XDG_CONFIG_HOME: join(home, '.config'),
        XDG_DATA_HOME: join(home, '.local', 'share'),
        XDG_STATE_HOME: join(home, '.local', 'state'),
    };
}

// value: a home seeded with what another program keeps in it: its state, its data and its settings.
function seeded(place: Place): void {
    // invariant: an occupied tart slot prevents a first-run download during the memory proof.
    mkdirSync(join(place.data, 'tart'), { mode: 0o700, recursive: true });
    theirs(join(place.root, 'other'));
    for (const [name, content] of [
        ['.local/share/other/machines.json', '[]\n'],
        ['.config/other/settings.yaml', 'theme: dark\n'],
    ] as const) {
        mkdirSync(join(place.home, name, '..'), { mode: 0o700, recursive: true });
        writeFileSync(join(place.home, name), content, { mode: 0o600 });
    }
}

// value: the one line a call answers, asked of the engine on a connection of its own.
async function call(place: Place, line: string): Promise<string> {
    const answered = await asked(place.socket, line);
    const [said = ''] = answered.split('\n');
    return said;
}

// value: an install from before package receipts.
const earlierInstall = new TextEncoder().encode(
    JSON.stringify({
        kind: 'install',
        machine: 'dev',
        plugin: 'tool',
        way: 'apt',
        names: ['tool', 'git'],
        added: ['tool'],
        source: `sha256:${'0'.repeat(64)}`,
    }),
);

function oldJournal(place: Place, stamp: number): Uint8Array {
    mkdirSync(place.state, { mode: 0o700, recursive: true });
    const file = join(place.state, 'memory.db');
    const db = new Database(file);
    const at = new Date(Date.now() - 60_000).toISOString();
    const bytes = new TextEncoder().encode(
        JSON.stringify({ kind: 'journal-line', at, call: 'machine.start', outcome: 'done' }),
    );
    try {
        db.run(
            'CREATE TABLE row (store TEXT NOT NULL, key TEXT NOT NULL, document BLOB NOT NULL, PRIMARY KEY (store, key)) WITHOUT ROWID',
        );
        db.run(`PRAGMA user_version = ${String(stamp)}`);
        db.run('INSERT INTO row VALUES (?, ?, ?)', [
            'plugins.installs',
            'tool on dev',
            earlierInstall,
        ]);
        db.run('INSERT INTO row VALUES (?, ?, ?)', [
            'journal.lines',
            at.replace('Z', '000000Z/000000'),
            bytes,
        ]);
    } finally {
        db.close();
    }
    chmodSync(file, 0o600);
    return bytes;
}

// value: the memory the code of v0.2.0 made, with two clones no Mac holds and one address.
const left = join(
    import.meta.dirname,
    '../../../../../packages/core/engine/memory/specs/memory/followed/__fixtures__/released-0.2.0.db',
);

async function upgradedSources(): Promise<void> {
    // Given - the memory v0.2.0 left, at the place of the engine
    const place = placed();
    mkdirSync(place.state, { mode: 0o700, recursive: true });
    const file = join(place.state, 'memory.db');
    copyFileSync(left, file);
    chmodSync(file, 0o600);
    const adds = defaults(place.home);
    const missing: unknown = expect.stringContaining('is not there');

    // When - this engine opens it and is asked for its sources
    const engine = opened(place.home, adds);
    const ready = await soon(async () => await answers(place.socket));
    const said = told(place.home, ['sources', 'list', '--json'], adds).stdout;
    await engine.stdin.end();
    await endedWithin(engine);

    // Then - both folders are listed with why they cannot be read, and the address with its commit
    expect(ready).toBe(true);
    expect(JSON.parse(said)).toMatchObject({
        data: {
            sources: [
                {
                    fault: missing,
                    name: 'fleet',
                    path: '/Users/example/Developer/estate/infra/fleet',
                },
                {
                    fault: missing,
                    name: 'harbour',
                    path: '/Users/example/Developer/harbour',
                },
                { commit: 'c'.repeat(40), folder: 'library', name: 'shared' },
            ],
        },
    });
}

async function upgradedJournal(stamp: number): Promise<void> {
    // Given - a database with journal and install records written by an older release
    const place = placed();
    const bytes = oldJournal(place, stamp);
    const adds = defaults(place.home);

    // When - start the current engine on that database
    const engine = opened(place.home, adds);
    const ready = await soon(async () => await answers(place.socket));
    try {
        // Then - the upgraded database retains both original documents and records the reset
        expect(ready).toBe(true);
        expect(told(place.home, ['memory', 'reset', '--confirm', 'reset'], adds).exit).toBe(0);
        const answer = await call(place, '{"call":"journal.show","input":{}}');
        expect(JSON.parse(answer)).toMatchObject({
            answer: {
                damaged: [],
                lines: [
                    { call: 'machine.start', outcome: 'done' },
                    { call: 'memory.reset', outcome: 'done' },
                ],
            },
        });
    } finally {
        await engine.stdin.end();
        await endedWithin(engine);
    }
    const db = new Database(
        `file:${join(place.state, 'memory.db')}?mode=ro&immutable=1`,
        constants.SQLITE_OPEN_READONLY + constants.SQLITE_OPEN_URI,
    );
    try {
        expect(db.query('PRAGMA user_version').get()).toStrictEqual({
            user_version: 1_720_766_852,
        });
        expect(
            db.query("SELECT count(*) AS lost FROM row WHERE store = 'memory.aside'").get(),
        ).toStrictEqual({ lost: 0 });
        const rows = db
            .query<{ document: Uint8Array }, []>(
                "SELECT document FROM row WHERE store = 'journal.lines' ORDER BY key",
            )
            .all();
        expect(rows).toHaveLength(2);
        expect(rows[0]?.document).toStrictEqual(bytes);
        const plugin = db
            .query<{ document: Uint8Array }, []>(
                "SELECT document FROM row WHERE store = 'plugins.installs' AND key = 'tool on dev'",
            )
            .get();
        expect(plugin?.document).toStrictEqual(earlierInstall);
    } finally {
        db.close();
    }
}

describe('memory', () => {
    test.each([
        74_867_634, 1_154_421_698, 1_490_653_364, 1_187_370_051, 86_499_533, 1_642_673_982,
        1_051_441_738, 1_134_116_455, 1_150_430_136, 331_280_282, 687_669_638, 328_313_342,
    ])(
        'journal and install records at stamp %i survive the real SQLite upgrade byte for byte',
        upgradedJournal,
        60_000,
    );

    // invariant: the memory is the engine's own, and a reset reaches nothing else. In a home seeded with what another
    // program keeps, `reset` with Spwn closed says that Spwn is not open and adds no path; the engine opened makes its
    // memory at 0600 in its own folder alone; `reset` and `memory reset` both reach `memory.reset`, confirmed by
    // `--confirm reset` and never by `--yes` or another word, and each reset is an act the journal keeps; every seeded
    // path is the same bytes with the same time of change, and every path the engine made lies in the folder of its
    // state, but the folder of its machines, in the folder of its data, and the `tart` a Mac places there, which may have
    // made its own two empty folders beside the machines.
    test('testTheMemoryIsTheEnginesAlone: reset with Spwn closed moves nothing, the memory is a file of the engine at 0600, each reset confirmed by its word alone is kept by the journal, and nothing outside its folders moves', async () => {
        // Given - a home seeded with another program's tree, the roots of the system at their defaults
        const place = placed();
        seeded(place);
        const adds = defaults(place.home);
        const before = inventory(place.home);

        // When - reset is asked with Spwn closed, then the engine is opened, the resets asked, and the journal read
        const closed = told(place.home, ['reset', '--confirm', 'reset'], adds);
        const closedMoves = moved(before, inventory(place.home), () => false);
        const engine = opened(place.home, adds);
        const opening = await soon(async () => await answers(place.socket));
        const memory = lstatSync(join(place.state, 'memory.db'));
        const unworded = [
            ['reset', '--yes'],
            ['memory', 'reset', '--confirm', 'memory'],
        ].map((words) => told(place.home, words, adds).exit);
        const dumped = await call(place, '{"call":"memory.dump","input":{}}');
        const worded = [
            ['reset', '--confirm', 'reset'],
            ['memory', 'reset', '--confirm', 'reset'],
        ].map((words) => told(place.home, words, adds).exit);
        const shown = await call(place, '{"call":"journal.show","input":{}}');
        const journal = [
            ...shown.matchAll(/"call":"(?<call>[^"]+)","outcome":"(?<outcome>[^"]+)"/gu),
        ];
        await engine.stdin.end();
        const ended = await endedWithin(engine);
        const ownPaths = new Set([
            '.local/state/spwn-next',
            '.local/share/spwn-next',
            '.local/share/spwn-next/vms',
        ]);
        // value: what an engine of a Mac with no `tart` of its own makes as it opens, in its folder of data.
        const placedTart = /^\.local\/share\/spwn-next\/tart(?:\.placing-[\da-f-]{36})?(?:\/|$)/u;
        // value: the two empty folders that `tart` makes in the folder of the machines, when it is asked before the end.
        const madeByTart = /^\.local\/share\/spwn-next\/vms\/(?:cache|tmp)$/u;
        const moves = moved(
            before,
            inventory(place.home),
            (name) =>
                ownPaths.has(name) ||
                name.startsWith('.local/state/spwn-next/') ||
                (process.platform === 'darwin' && (placedTart.test(name) || madeByTart.test(name))),
        );

        // Then - closed it said not open and moved nothing; open, its memory its own, each reset kept, nothing else moved
        expect([closed.exit, closed.stderr, closedMoves]).toStrictEqual([
            3,
            'Spwn Next is not open\n  repair: open it: spwn-next open\n',
            [],
        ]);
        expect([
            opening,
            memory.isFile(),
            memory.mode % 0o1000,
            unworded,
            dumped.startsWith('{"answer":{"rows":'),
            worded,
        ]).toStrictEqual([true, true, 0o600, [2, 2], true, [0, 0]]);
        expect(journal.map((line) => [line.groups?.call, line.groups?.outcome])).toStrictEqual([
            ['memory.reset', 'done'],
            ['memory.reset', 'done'],
        ]);
        expect([ended, moves]).toStrictEqual([0, []]);
    }, 60_000);

    // invariant: a secret handed to an act reaches no line. An act is asked with a token in its words, and the engine
    // runs with one in its environment; the act's refusal quotes the token, the journal keeps a line for the act, and
    // neither the journal nor the memory dumped holds either token anywhere.
    test('testASecretHandedToAnActReachesNoLine: a token in the words of an act and one in the environment of the engine reach neither the journal nor the memory', async () => {
        // Given - an engine run with a token in its environment
        const argued = 'tok3n-s3cret';
        const environed = 'tok3n-env-s3cret';
        const place = placed();
        const engine = opened(place.home, {
            ...defaults(place.home),
            SPWN_PROOF_TOKEN: environed,
        });
        const opening = await soon(async () => await answers(place.socket));

        // When - an act is asked with the other token as its machine, then the journal and the memory are read
        const refused = await call(
            place,
            `{"call":"machinefile.apply","input":{"machine":"${argued}"},"yes":true}`,
        );
        const shown = await call(place, '{"call":"journal.show","input":{}}');
        const dumped = await call(place, '{"call":"memory.dump","input":{}}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the refusal quoted the token, the journal kept the act, and no token reached a line
        expect([
            opening,
            refused.startsWith('{"failure":'),
            refused.includes(argued),
            shown.includes('"call":"machinefile.apply"'),
            dumped.includes('journal.lines'),
            [argued, environed].map((token) => shown.includes(token) || dumped.includes(token)),
            ended,
        ]).toStrictEqual([true, true, true, true, true, [false, false], 0]);
    }, 60_000);

    test(
        'the sources v0.2.0 followed are all listed, its clones as folders though neither stands',
        upgradedSources,
    );
});
