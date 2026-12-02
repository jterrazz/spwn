import { closed, foreign, unopened } from '../../../contract/memory.ts';
import type { Found, Place } from '../../../contract/memory.ts';

// value: the name of the memory in the folder the engine holds, and the names the database keeps beside it.
export const file = 'memory.db';

export const companions = [`${file}-wal`, `${file}-shm`, `${file}-journal`] as const;

// value: the name the copy of the memory takes before a chain runs on it: the number of the shape it holds.
export function before(number: number): string {
    return `${file}.before-${String(number)}`;
}

// value: whether a file is a regular file of the process's user alone, with one name: no bit of its mode for its
// group or for others.
function ownFile(place: Place, found: Found): boolean {
    return (
        found.kind === 'file' &&
        found.uid === place.uid &&
        found.nlink === 1 &&
        found.mode % 0o100 === 0
    );
}

async function standing(place: Place, name: string): Promise<Found | undefined> {
    try {
        return await place.at(name);
    } catch (error) {
        throw unopened.because(name, error);
    }
}

// invariant: a name in the folder is a regular file of its owner alone with one name, or nothing when nothing may
// stand there; anything else is refused and left as it is.
export async function owned(place: Place, name: string, missing: boolean): Promise<void> {
    const found = await standing(place, name);
    if (found === undefined && !missing) {
        throw unopened.of(`${name}: not there`);
    }
    if (found !== undefined && !ownFile(place, found)) {
        throw foreign.of(`${name}: not a file of the memory's own`);
    }
}

// value: the file at a name, made through the place at 0600 when it is missing, never through a link.
export async function made(place: Place, name: string): Promise<'link' | Found> {
    try {
        return await place.made(name);
    } catch (error) {
        throw unopened.because(name, error);
    }
}

// value: the file of the memory, made when it is missing, and judged as it is opened.
export async function madeMemory(place: Place): Promise<Found> {
    const found = await made(place, file);
    if (found === 'link') {
        throw foreign.of(`${file}: a link`);
    }
    if (!ownFile(place, found)) {
        throw foreign.of(`${file}: not a file of the memory's own`);
    }
    return found;
}

// invariant: the folder the memory opens in is the folder the engine holds, by the path it is held at, and each file
// of the memory, and each one the database keeps beside it, is its owner's alone, before anything is opened.
export async function checked(place: Place, who: 'engine' | 'reader'): Promise<void> {
    if (!(await place.here())) {
        throw foreign.of(`${file}: the ${who} does not work in the folder it holds`);
    }
    for (const name of [file, ...companions]) {
        await owned(place, name, true);
    }
}

// invariant: the file the database opened is the one checked: the name in the folder still stands for it once open.
export async function unmoved(place: Place, opened: Found): Promise<void> {
    const now = await place.at(file).catch(() => undefined);
    if (now?.dev !== opened.dev || now.ino !== opened.ino) {
        throw foreign.of(`${file}: the file opened is not the one checked`);
    }
}

// value: the companions that hold writes the file does not, when an engine ended before folding them in.
const logs = [`${file}-wal`, `${file}-journal`] as const;

// invariant: a log of writes an engine ended before folding in is never read past: only the engine folds it in.
export async function unfolded(place: Place): Promise<void> {
    for (const name of logs) {
        const found = await standing(place, name);
        if (found !== undefined && found.size > 0) {
            throw closed.of(
                `${name}: writes an engine ended before folding in, which only the engine reads`,
            );
        }
    }
}
