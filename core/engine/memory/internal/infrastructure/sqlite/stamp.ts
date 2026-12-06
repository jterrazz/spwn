import type { Database } from 'bun:sqlite';

import { otherShape, unopened } from '../../../contract/memory.ts';
import type { Place } from '../../../contract/memory.ts';
import { verdict } from '../../domain/releases.ts';
import type { Held, Release, Verdict } from '../../domain/releases.ts';
import { file } from './checks.ts';
import type { Driver } from './driver.ts';
import { shapeOf } from './rows.ts';

// value: what a memory says of its shape: the stamp it carries, how many objects its schema holds, and whether they are
// the table of rows alone, as this build makes it.
export type Shape = Held;

// invariant: a memory is read only when it carries the stamp of this build over the table of rows alone, when it is a
// file made and never given anything, which carries no stamp, or when this build is the last release and the memory
// one of an earlier release over the table of rows alone, which is brought forward: every other file, a memory of a
// later release or of a build of development, or a file another program made, is refused, and nothing of it is read or
// written.
export function refusedUnless(
    shape: Shape,
    stamp: number,
    ledger: readonly Release[],
): Exclude<Verdict, 'refused'> {
    const found = verdict(shape, stamp, ledger);
    if (found !== 'refused') {
        return found;
    }
    throw otherShape.of(
        shape.number === stamp || shape.number === 0
            ? `${file}: it holds ${String(shape.objects)} objects of its own that are no table of rows of this build`
            : `${file}: shape ${String(shape.number)}, and this build reads ${String(stamp)}`,
    );
}

// value: the stamp of this build, written in the step that gives a memory its table or brings it forward.
export function shaped(database: Database, stamp: number): void {
    try {
        database.run(`PRAGMA user_version = ${String(stamp)}`);
    } catch (error) {
        throw unopened.because(file, error);
    }
}

function judgedShape(database: Database): Shape {
    try {
        return shapeOf(database);
    } finally {
        database.close(false);
    }
}

// invariant: the shape a memory holds is judged before it is opened to write, on a connection that writes nothing and
// folds nothing in: immutable when no log holds writes beside it, else read-only with that log read. A memory of
// another shape is refused there, every byte of it and of its log left as it was.
export async function judged(
    driver: Driver,
    place: Place,
    stamp: number,
    ledger: readonly Release[],
): Promise<void> {
    let shape: Shape;
    try {
        const log = await place.at(`${file}-wal`);
        const how = log !== undefined && log.size > 0 ? 'judge' : 'read';
        shape = judgedShape(driver.open(place, file, how));
    } catch (error) {
        throw unopened.because(file, error);
    }
    refusedUnless(shape, stamp, ledger);
}
