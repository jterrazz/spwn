import { writeSync } from 'node:fs';

import { background } from '../../../../../../../kernel/confirmation/context.ts';
import { rowsOf } from '../../rows.ts';
import { open } from '../../sqlite.ts';
import { ours, placeOf } from '../__setup__/place.ts';

// value: the writer the crash proof kills: a program of its own, run on one folder with the moment it waits at as its
// words, which says the moment on its output once it is reached, then waits to be killed: `between` two writes, or
// `inside` a step; at `through` it waits for nothing and ends once its rows are written.

const encoder = new TextEncoder();
const [dir = '', moment = ''] = process.argv.slice(2);
const place = placeOf(dir);

function said(words: string): void {
    writeSync(1, `${words}\n`);
}

function waits(): void {
    Bun.sleepSync(3_600_000);
}

const shelf = await open(place, ours);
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
if (moment === 'inside') {
    shelf.step(() => {
        const rows = rowsOf(shelf.database);
        for (const row of rows.list('probe.kept')) {
            rows.put(row.store, row.key, encoder.encode('overwritten'));
        }
        for (let i = 0; i < 20_000; i += 1) {
            rows.put('probe.partial', String(i), new Uint8Array(1024));
        }
        said('inside');
        waits();
    });
}
await shelf.close();
said('through');
