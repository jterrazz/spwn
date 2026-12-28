import { join } from 'node:path';

import { background } from '../../../../../../../kernel/confirmation/context.ts';
import type { Place } from '../../../../../contract/memory.ts';
import { file, open } from '../../sqlite.ts';
import { ours, outside, shapeOf } from './held.ts';

const context = background();
const decoder = new TextDecoder();

// value: whether a writer, a program of its own, said the moment it waits at before its output ended; it is then
// killed with no warning, or, at `through`, left to end.
export async function ran(writer: string, dir: string, moment: string): Promise<boolean> {
    const child = Bun.spawn([process.execPath, writer, dir, moment], {
        stderr: 'ignore',
        stdout: 'pipe',
    });
    const reader = child.stdout.getReader();
    let output = '';
    let reached = false;
    while (!reached) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        output += decoder.decode(value);
        reached = output.split('\n').some((line) => line.trim() === moment);
    }
    if (moment !== 'through') {
        child.kill('SIGKILL');
    }
    await child.exited;
    return reached;
}

// value: what the memory holds once the engine opens it again: whether it is whole, its kept rows, the rows of the
// step, and the stamp of its shape.
export async function after(dir: string, place: Place): Promise<unknown> {
    const shelf = await open(place, ours);
    const kept = await shelf.list(context, 'probe.kept');
    const partial = await shelf.list(context, 'probe.partial');
    await shelf.close();
    const integrity = outside(
        join(dir, file),
        (database) =>
            database.query<{ integrity_check: string }, []>('PRAGMA integrity_check').get()
                ?.integrity_check,
    );
    return {
        integrity,
        kept: kept.map((row) => `${row.key}=${decoder.decode(row.document)}`),
        partial: partial.length,
        shape: shapeOf(join(dir, file)),
    };
}

// value: the hundred rows the writer finishes before any moment it waits at.
export const hundred = Array.from(
    { length: 100 },
    (_, i) => `k${String(i).padStart(3, '0')}=kind: probe\nn: ${String(i)}\n`,
);
