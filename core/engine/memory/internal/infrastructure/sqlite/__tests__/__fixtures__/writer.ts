import { writeSync } from 'node:fs';

import { background } from '../../../../../../../kernel/confirmation/context.ts';
import { disk } from '../../driver.ts';
import type { Driver } from '../../driver.ts';
import { rowsOf } from '../../rows.ts';
import { open } from '../../sqlite.ts';
import { ours, placeOf } from '../__setup__/place.ts';
import { later, ledger, toC } from '../__setup__/released.ts';

// value: the writer the crash proof kills: a program of its own, run on one folder with the moment it waits at as its
// words, which says the moment on its output once it is reached, then waits to be killed: `between` two writes, or
// `inside` a step; at `through` it waits for nothing and ends once its rows are written; at `migrating`, inside the
// step of the release C that brings the memory of its folder forward; at `filling`, inside the step that fills the copy
// kept before it.

const encoder = new TextEncoder();
const [dir = '', moment = ''] = process.argv.slice(2);
const place = placeOf(dir);

function said(words: string): void {
    writeSync(1, `${words}\n`);
}

function waits(): void {
    Bun.sleepSync(3_600_000);
}

// value: the driver of the disk that, in the step that fills a copy, waits once its rows are written. They go to the
// disk as they come, as those of a memory longer than SQLite keeps at hand: the one of a Mac keeps 80 MB.
const filling: Driver = {
    open: (at, name, how) => {
        const database = disk.open(at, name, how);
        const run = database.run.bind(database);
        const slow: typeof database.run = (sql, ...bindings) => {
            if (sql.startsWith('INSERT INTO copy.row')) {
                run('PRAGMA copy.cache_size = 100');
                run('PRAGMA copy.cache_spill = 100');
            }
            if (sql.startsWith('PRAGMA copy.user_version')) {
                said('filling');
                waits();
            }
            return run(sql, ...bindings);
        };
        database.run = slow;
        return database;
    },
};

if (moment === 'filling') {
    await open(place, later, filling, ledger());
}

if (moment === 'migrating') {
    await open(place, later, disk, [
        ...ledger().slice(0, 2),
        {
            release: 'c',
            stamp: later,
            step: (rows) => {
                toC(rows);
                for (let i = 0; i < 20_000; i += 1) {
                    rows.put('probe.partial', String(i), new Uint8Array(1024));
                }
                said('migrating');
                waits();
            },
        },
    ]);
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
