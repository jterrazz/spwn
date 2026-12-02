import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { marshal } from '../../../kernel/call/json.ts';
import type { Handler } from '../../../kernel/call/meta.ts';
import { named } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../kernel/failure/failure.ts';
import { declare, kept, refillable } from '../../../kernel/record/record.ts';
import {
    Document,
    label,
    object,
    optional,
    required,
    string,
} from '../../../kernel/schema/schema.ts';
import { compose, disk } from '../composition.ts';
import {
    outside,
    placeOf,
    scratch,
} from '../internal/infrastructure/sqlite/__tests__/__setup__/held.ts';

// value: the memories the oracle wrote, each beside what the oracle answered on its own copies of it, made by
// `__legacy__/go/specs/port/memory/driver` and frozen here, so the proof outlives the Go.
const oracle = join(import.meta.dir, '__fixtures__/oracle');
const fixtures = readdirSync(oracle).toSorted();

const context = background();

const says = required(string(), 'what it says', label);
const since = optional(string(), 'since when', label);

const described = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says, since }),
});

// value: the stores the oracle's expectations were composed with, as its driver declares them.
const stores = [
    declare('journal.lines', kept, described),
    declare('machine.machines', kept, described),
    declare('probe.seen', refillable, described),
    declare('probe.mirror', refillable, described),
];

// value: a copy of a fixture in a folder of its own at 0700, each file at 0600.
function copied(from: string, into: string): string {
    mkdirSync(into, { mode: 0o700 });
    for (const name of readdirSync(from)) {
        copyFileSync(join(from, name), join(into, name));
        chmodSync(join(into, name), 0o600);
    }
    return into;
}

// value: a failure as the oracle's driver writes it: its code and its subject, or the words of an error none declares.
function refusal(error: unknown): string {
    const declared = failure(error);
    return declared === undefined
        ? `error ${String(error)}\n`
        : `failure ${declared.mode.code}\n${declared.subject}\n`;
}

// value: what a call answered, as the wire writes it, or its failure as the oracle's driver writes it.
async function answered(act: () => Promise<unknown>): Promise<string> {
    try {
        return `${marshal(await act())}\n`;
    } catch (error) {
        return refusal(error);
    }
}

function handler(calls: readonly Handler[], name: string): Handler {
    const found = calls.find((one) => one.meta().name === name);
    if (found === undefined) {
        throw new Error(`no call ${name}`);
    }
    return found;
}

function byBytes(one: string, other: string): number {
    return Buffer.compare(Buffer.from(one), Buffer.from(other));
}

type Listed = {
    readonly name: string;
    readonly sql: string;
    readonly tbl_name: string;
    readonly type: string;
};
type Kept = {
    readonly bytes: Uint8Array;
    readonly key: string;
    readonly kind: string;
    readonly store: string;
};

// value: the header, the shape, the schema, the rows and the integrity of one database, as the oracle's driver prints
// them.
function printed(path: string): string {
    const raw = readFileSync(path);
    if (raw.length < 100) {
        return `header none, ${String(raw.length)} bytes\n`;
    }
    return outside(path, (database) => {
        const shape = database.query<{ user_version: number }, []>('PRAGMA user_version').get();
        const schemas = database
            .query<Listed, []>(
                "SELECT type, name, tbl_name, coalesce(sql, '') AS sql FROM sqlite_schema ORDER BY name",
            )
            .all();
        const rows = schemas.some((one) => one.name === 'row')
            ? database
                  .query<Kept, []>(
                      'SELECT hex(store) AS store, hex(key) AS key, document AS bytes, typeof(document) AS kind FROM row ORDER BY store, key',
                  )
                  .all()
            : [];
        const integrity = database
            .query<{ integrity_check: string }, []>('PRAGMA integrity_check')
            .get();
        const lines = [
            `header ${String(raw[18])} ${String(raw[19])}`,
            `shape ${String(shape?.user_version)}`,
            ...schemas.map((one) => `schema ${one.type} ${one.name} ${one.tbl_name} ${one.sql}`),
            ...rows.map((row) => {
                const sum = createHash('sha256').update(row.bytes).digest('hex');
                return `row ${row.store.toLowerCase()} ${row.key.toLowerCase()} ${String(row.bytes.length)} ${sum} ${row.kind}`;
            }),
            `integrity ${String(integrity?.integrity_check)}`,
        ];
        return `${lines.join('\n')}\n`;
    });
}

// value: the state of a memory as the oracle's driver prints it: the names of its folder with their modes, then each
// database of the memory, each by what `printed` says of it.
function state(dir: string): string {
    const listed = readdirSync(dir).toSorted(byBytes);
    const folder = listed.map(
        (name) => `${name} ${(statSync(join(dir, name)).mode % 0o1000).toString(8)}\n`,
    );
    const databases = listed
        .filter((name) => name === 'memory.db' || name.startsWith('memory.db.before-'))
        .map((name) => `database ${name}\n${printed(join(dir, name))}`);
    return `folder\n${folder.join('')}${databases.join('')}`;
}

// value: a chain of the shape this build reads, 17 steps that change no row, as every step of the migrations' chain:
// that chain is the oracle's, step by step, by the migrations' own proof, and a brick reaches it through the engine's
// composition alone.
const chain = Array.from({ length: 17 }, (_, at) => ({
    change: (): void => undefined,
    number: at + 1,
    says: `step ${String(at + 1)}`,
    shapes: {},
}));

const memory = compose({ chain, driver: disk, stores });

// value: what the port answers with no engine on its own copy of a fixture: the dump, whole, of one store and of one
// no brick declares, or the refusal of the read.
async function recalled(fixture: string, work: string): Promise<Record<string, string>> {
    const copy = copied(fixture, join(work, 'recall'));
    try {
        const [calls, closed] = await memory.recall(placeOf(copy));
        const dump = handler(calls, 'memory.dump');
        const seen = {
            'dump-store.txt': await answered(
                async () => await dump.invoke(context, '{"store":"machine.machines"}'),
            ),
            'dump-undeclared.txt': await answered(
                async () => await dump.invoke(context, '{"store":"probe.undeclared"}'),
            ),
            'dump.txt': await answered(async () => await dump.invoke(context, '{}')),
        };
        await closed();
        return seen;
    } catch (error) {
        return { 'dump.txt': refusal(error) };
    }
}

// value: what the port answers on its own copies of a fixture, file by file as the oracle's driver writes them: what
// it answers with no engine, the state the engine's opening leaves, and the reset then the dump of what is left.
async function ported(fixture: string): Promise<Record<string, string>> {
    const work = scratch();
    const seen = await recalled(fixture, work);
    const opened = copied(fixture, join(work, 'opened'));
    let shut: () => Promise<void>;
    try {
        shut = await memory.open(placeOf(opened));
    } catch (error) {
        return { ...seen, 'opened-state.txt': state(opened), 'opened.txt': refusal(error) };
    }
    await shut();
    const resetting = copied(opened, join(work, 'reset'));
    const again = await memory.open(placeOf(resetting));
    const confirmed = named(context, 'reset');
    const emptied = handler(memory.calls, 'memory.reset');
    const reset = await answered(async () => await emptied.invoke(confirmed, '{}'));
    const left = await answered(
        async () => await handler(memory.calls, 'memory.dump').invoke(context, '{}'),
    );
    await again();
    return {
        ...seen,
        'opened-state.txt': state(opened),
        'opened.txt': 'opened\n',
        'reset-dump.txt': left,
        'reset.txt': reset,
    };
}

function expected(folder: string): Record<string, string> {
    return Object.fromEntries(
        readdirSync(folder)
            .toSorted()
            .map((name) => [name, readFileSync(join(folder, name), 'utf8')]),
    );
}

describe('composition', () => {
    test.each(fixtures)(
        'a memory the Go wrote opens unchanged, dumps and resets as the Go does: %s',
        async (name) => {
            // Given - a memory the oracle wrote, and what the oracle answered on it
            const want = expected(join(oracle, name, 'expected'));

            // When - the port reads it, opens it with this build's chain, and resets it
            const got = await ported(join(oracle, name, 'memory'));

            // Then - every answer and every state is the oracle's, byte for byte
            expect(got).toStrictEqual(want);
        },
    );
});
