import { constants as files } from 'node:fs';
import type { BigIntStats } from 'node:fs';
import { constants as system } from 'node:os';

import type { Answer, Described, Kind } from '../../../contract/kernel.ts';

const unnamed = 'an error the system did not name';

// value: the system's number for why a call threw, as the error names it, or the number of an input or output error.
export function errnoOf(thrown: unknown): number {
    const told: unknown =
        typeof thrown === 'object' && thrown !== null ? Reflect.get(thrown, 'code') : undefined;
    const known: unknown = typeof told === 'string' ? Reflect.get(system.errno, told) : undefined;
    return typeof known === 'number' ? known : system.errno.EIO;
}

// value: the system's word for a number, as the system the program runs on numbers it.
export function named(errno: number): string {
    return Object.entries(system.errno).find(([, number]) => number === errno)?.[0] ?? unnamed;
}

const fileKinds: Readonly<Record<number, Kind>> = {
    [files.S_IFDIR]: 'folder',
    [files.S_IFLNK]: 'link',
    [files.S_IFREG]: 'file',
    [files.S_IFSOCK]: 'socket',
};

// invariant: the kind of a file is what its mode holds above the twelve bits of its permissions and marks.
export function kindOf(mode: number): Kind {
    return fileKinds[mode - (mode % 0o1_0000)] ?? 'other';
}

export function described(stat: BigIntStats): Described {
    const mode = Number(stat.mode);
    return {
        dev: stat.dev,
        ino: stat.ino,
        kind: kindOf(mode),
        mode,
        mtime: Number(stat.mtimeMs),
        nlink: Number(stat.nlink),
        size: Number(stat.size),
        uid: Number(stat.uid),
    };
}

// value: a call of `node:fs` answered: its value, or the system's number for why it threw.
export async function settled<Value>(call: () => Value): Promise<Answer<Value>> {
    try {
        return await Promise.resolve({ value: call() });
    } catch (error) {
        return await Promise.resolve({ errno: errnoOf(error) });
    }
}

// value: a call of `node:fs` that answers nothing, answered: nothing, or the system's number for why it threw.
export async function done(call: () => unknown): Promise<Answer<undefined>> {
    const told = await settled(call);
    return 'errno' in told ? told : { value: undefined };
}
