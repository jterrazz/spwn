import { writeSync } from 'node:fs';

import { background } from '../../../../../../../kernel/confirmation/context.ts';
import type { Rows } from '../../../../../contract/memory.ts';
import { open } from '../../sqlite.ts';
import { placeOf } from '../__setup__/place.ts';

// value: the writer the crash proof kills: a program of its own, run on one folder with the moment it waits at as its
// words, which says the moment on its output once it is reached, then waits to be killed; at `through` it waits for
// nothing and ends once its rows are written.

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
if (moment === 'through') {
    said('through');
} else {
    await open(place, [
        { change: rewritten, number: 1, says: 'rewrites every row, then waits', shapes: {} },
    ]);
}
