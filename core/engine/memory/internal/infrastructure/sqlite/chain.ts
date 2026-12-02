import type { Database } from 'bun:sqlite';

import { newer, stepFailed, unopened } from '../../../contract/memory.ts';
import type { Place, Step } from '../../../contract/memory.ts';
import { file } from './checks.ts';
import type { Driver } from './driver.ts';
import { rowsOf, shapeOf } from './rows.ts';

// value: the number of the last step of a chain, the shape it brings a memory to; 0 for no step.
export function headOf(chain: readonly Step[]): number {
    return chain.at(-1)?.number ?? 0;
}

export function refusedNewer(number: number, head: number): Error {
    return newer.of(`${file}: shape ${String(number)}, and this build reads ${String(head)}`);
}

// value: the shape a memory is brought to, written in the step that brings it there.
export function shaped(database: Database, number: number): void {
    try {
        database.run(`PRAGMA user_version = ${String(number)}`);
    } catch (error) {
        throw unopened.because(file, error);
    }
}

function ran(database: Database, chain: readonly Step[], head: number): void {
    const { number } = shapeOf(database);
    if (number > head) {
        throw refusedNewer(number, head);
    }
    if (number === head) {
        return;
    }
    const rows = rowsOf(database);
    for (const step of chain.filter((one) => one.number > number)) {
        try {
            step.change(rows);
        } catch (error) {
            throw stepFailed.because(`step ${String(step.number)}, ${step.says}`, error);
        }
    }
    shaped(database, head);
}

function judgedShape(database: Database): number {
    try {
        return (
            database.query<{ user_version: number }, []>('PRAGMA user_version').get()
                ?.user_version ?? 0
        );
    } finally {
        database.close(false);
    }
}

// invariant: the shape a memory holds is judged before it is opened to write, on a connection that writes nothing and
// folds nothing in: immutable when no log holds writes beside it, else read-only with that log read. A memory of a
// newer shape is refused there, every byte of it and of its log left as it was.
export async function judged(driver: Driver, place: Place, head: number): Promise<void> {
    let number: number;
    try {
        const log = await place.at(`${file}-wal`);
        const how = log !== undefined && log.size > 0 ? 'judge' : 'read';
        number = judgedShape(driver.open(place, file, how));
    } catch (error) {
        throw unopened.because(file, error);
    }
    if (number > head) {
        throw refusedNewer(number, head);
    }
}

// invariant: the chain runs in one step, begun immediate, from the shape the memory holds when that step begins, read
// again inside it, so a chain another opener ran already is never run again; a step that fails rolls every step back.
export function chained(database: Database, chain: readonly Step[]): void {
    database
        .transaction(() => {
            ran(database, chain, headOf(chain));
        })
        .immediate();
}
