import { constants, Database } from 'bun:sqlite';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { marshal } from '../../../../../../kernel/call/json.ts';
import type { Handler } from '../../../../../../kernel/call/meta.ts';
import { named } from '../../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { declare, kept, refillable } from '../../../../../../kernel/record/record.ts';
import { Document, label, object, optional, required, string } from '../../../../../../kernel/schema/schema.ts';
import { chain } from '../../../../../migrations/composition.ts';
import { compose, disk } from '../../../../composition.ts';
import { placeOf, scratch } from './__setup__/held.ts';

// value: the memories the oracle wrote, each beside what the oracle answered on its own copies of it, made by
// `__legacy__/go/specs/port/memory/driver` (`expect`) and frozen here so the proof outlives the Go.
const oracle = join(import.meta.dir, '__fixtures__', 'oracle');
const fixtures = readdirSync(oracle).toSorted();

const context = background();

const described = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', {
        says: required(string(), 'what it says', label),
        since: optional(string(), 'since when', label),
    }),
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

// value: what a call answered, as the wire writes it, or the code and the subject of the failure it answered, as the
// oracle's driver writes them.
async function answered(act: () => Promise<unknown>): Promise<string> {
    try {
        return `${marshal(await act())}\n`;
    } catch (error) {
        const declared = failure(error);
        return declared === undefined
            ? `error ${String(error)}\n`
            : `failure ${declared.mode.code}\n${declared.subject}\n`;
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

// value: the rows and the schema of one database, as the oracle's driver prints them.
function printed(path: string): string {
    const raw = readFileSync(path);
    if (raw.length < 100) {
        return `header none, ${String(raw.length)} bytes\n`;
    }
    const database = new Database(
        `file:${encodeURI(path)}?mode=ro&immutable=1`,
        constants.SQLITE_OPEN_READONLY | constants.SQLITE_OPEN_URI,
    );
    try {
        const lines = [`header ${String(raw[18])} ${String(raw[19])}`];
        const shape = database.query('PRAGMA user_version').get() as { user_version: number };
        lines.push(`shape ${String(shape.user_version)}`);
        const schemas = database
            .query(
                "SELECT type, name, tbl_name, coalesce(sql, '') AS sql FROM sqlite_schema ORDER BY name",
            )
            .all() as { name: string; sql: string; tbl_name: string; type: string }[];
        for (const one of schemas) {
            lines.push(`schema ${one.type} ${one.name} ${one.tbl_name} ${one.sql}`);
        }
        if (schemas.some((one) => one.name === 'row')) {
            const rows = database
                .query(
                    'SELECT hex(store) AS store, hex(key) AS key, document, typeof(document) AS kind FROM row ORDER BY store, key',
                )
                .all() as { document: Uint8Array; key: string; kind: string; store: string }[];
            for (const row of rows) {
                const sum = createHash('sha256').update(row.document).digest('hex');
                lines.push(
                    `row ${row.store.toLowerCase()} ${row.key.toLowerCase()} ${String(row.document.length)} ${sum} ${row.kind}`,
                );
            }
        }
        const integrity = database.query('PRAGMA integrity_check').get() as {
            integrity_check: string;
        };
        lines.push(`integrity ${integrity.integrity_check}`);
        return `${lines.join('\n')}\n`;
    } finally {
        database.close();
    }
}

// value: the state of a memory as the oracle's driver prints it: the names of its folder with their modes, then each
// database of the memory with its header's two journal bytes, its shape, its schema, its rows and its integrity.
function state(dir: string): string {
    const listed = readdirSync(dir).toSorted(byBytes);
    const folder = listed.map(
        (name) => `${name} ${(statSync(join(dir, name)).mode & 0o777).toString(8)}\n`,
    );
    const databases = listed
        .filter((name) => name === 'memory.db' || name.startsWith('memory.db.before-'))
        .map((name) => `database ${name}\n${printed(join(dir, name))}`);
    return `folder\n${folder.join('')}${databases.join('')}`;
}

// value: what the port answers on its own copies of a fixture, file by file as the oracle's driver writes them.
async function ported(fixture: string): Promise<Record<string, string>> {
    const memory = compose({ chain: chain(), driver: disk, stores });
    const seen: Record<string, string> = {};
    const work = scratch();
    try {
        const [recalled, closed] = await memory.recall(
            placeOf(copied(fixture, join(work, 'recall'))),
        );
        const dump = handler(recalled, 'memory.dump');
        seen['dump.txt'] = await answered(async () => await dump.invoke(context, '{}'));
        seen['dump-store.txt'] = await answered(
            async () => await dump.invoke(context, '{"store":"machine.machines"}'),
        );
        seen['dump-undeclared.txt'] = await answered(
            async () => await dump.invoke(context, '{"store":"probe.undeclared"}'),
        );
        await closed();
    } catch (error) {
        seen['dump.txt'] = await answered(async () => await Promise.reject(error));
    }
    const opened = copied(fixture, join(work, 'opened'));
    let shut: () => Promise<void>;
    try {
        shut = await memory.open(placeOf(opened));
    } catch (error) {
        seen['opened.txt'] = await answered(async () => await Promise.reject(error));
        seen['opened-state.txt'] = state(opened);
        return seen;
    }
    await shut();
    seen['opened.txt'] = 'opened\n';
    seen['opened-state.txt'] = state(opened);
    const again = await memory.open(placeOf(copied(opened, join(work, 'reset'))));
    seen['reset.txt'] = await answered(
        async () =>
            await handler(memory.calls, 'memory.reset').invoke(named(context, 'reset'), '{}'),
    );
    seen['reset-dump.txt'] = await answered(
        async () => await handler(memory.calls, 'memory.dump').invoke(context, '{}'),
    );
    await again();
    return seen;
}

function expected(folder: string): Record<string, string> {
    return Object.fromEntries(
        readdirSync(folder)
            .toSorted()
            .map((name) => [name, readFileSync(join(folder, name), 'utf8')]),
    );
}

describe('oracle', () => {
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
