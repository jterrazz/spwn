import { Database } from 'bun:sqlite';
import { writeSync } from 'node:fs';

import { background } from '../../../../../../../kernel/confirmation/context.ts';
import type { Rows } from '../../../../../contract/memory.ts';
import { disk } from '../../driver.ts';
import type { Driver } from '../../driver.ts';
import { statements } from '../../rows.ts';
import { open } from '../../sqlite.ts';
import { placeOf } from '../__setup__/place.ts';

// value: the writer the crash proof kills: a program of its own, run on one folder with the moment it waits at as its
// words, which says the moment on its output once it is reached, then waits to be killed: `between` two writes,
// `inside` the chain's step, `copying` inside the copy before the chain, `copied` once the copy is written and before
// it is moved to its name; at `through` it waits for nothing and ends once its rows are written.

const encoder = new TextEncoder();
const [dir = '', moment = ''] = process.argv.slice(2);
const place = placeOf(dir);

function said(words: string): void {
    writeSync(1, `${words}\n`);
}

function waits(): void {
    Bun.sleepSync(3_600_000);
}

function rewritten(rows: Rows): void {
    for (const row of rows.list('probe.kept')) {
        rows.put(row.store, row.key, encoder.encode('overwritten'));
    }
    for (let i = 0; i < 20_000; i += 1) {
        rows.put('probe.partial', String(i), new Uint8Array(1024));
    }
    said('inside');
    waits();
}

const shelf = await open(place, []);
for (let i = 0; i < 100; i += 1) {
    await shelf.put(
        background(),
        'probe.kept',
        `k${String(i).padStart(3, '0')}`,
        encoder.encode(`kind: probe\nn: ${String(i)}\n`),
    );
}
if (moment === 'between') {
    said('between');
    waits();
}
await shelf.close();

// value: the driver of the moments of the copy: inside it, a copy begun and half written in a step never ended; or
// after it, the copy written whole and not yet moved to its name.
const copying: Driver = {
    ...disk,
    copy: (database, at, name) => {
        if (moment === 'copied') {
            disk.copy(database, at, name);
        } else {
            const half = new Database(`${at.path}/${name}`);
            half.run('BEGIN IMMEDIATE');
            half.run(statements.table);
            half.run(statements.upsert, ['probe.kept', 'k000', encoder.encode('half')]);
        }
        said(moment);
        waits();
    },
};

if (moment === 'through') {
    said('through');
} else {
    await open(
        place,
        [{ change: rewritten, number: 1, says: 'rewrites every row, then waits', shapes: {} }],
        moment === 'copying' || moment === 'copied' ? copying : disk,
    );
}
