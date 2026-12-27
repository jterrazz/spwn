import { constants as files } from 'node:fs';
import type { BigIntStats } from 'node:fs';
import { constants as system } from 'node:os';

import type { Answer, Described, Kind } from '../../../contract/kernel.ts';

const unnamed = 'an error the system did not name';

// value: how a thrown error becomes the number a verb answers, and that number the error's word again.
export type Numbering = {
    readonly named: (errno: number) => string;
    readonly numbered: (thrown: unknown) => number;
};

// invariant: a code the system numbers is its number; any other code a call throws is given a number below zero the
// first time it is met, so a sentence names the code as it was thrown, never an error it was not; an error with no
// code is numbered 0, which the system gives no error, and named as one the system did not name.
export function numbering(): Numbering {
    const others: string[] = [];
    return {
        named: (errno) =>
            errno < 0
                ? (others[-errno - 1] ?? unnamed)
                : (Object.entries(system.errno).find(([, number]) => number === errno)?.[0] ??
                  unnamed),
        numbered: (thrown) => {
            const told: unknown =
                typeof thrown === 'object' && thrown !== null
                    ? Reflect.get(thrown, 'code')
                    : undefined;
            if (typeof told !== 'string') {
                return 0;
            }
            const known: unknown = Reflect.get(system.errno, told);
            if (typeof known === 'number') {
                return known;
            }
            if (!others.includes(told)) {
                others.push(told);
            }
            return -(others.indexOf(told) + 1);
        },
    };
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
        born: stat.birthtimeNs,
        dev: stat.dev,
        ino: stat.ino,
        kind: kindOf(mode),
        mode,
        mtime: Number(stat.mtimeMs),
        nlink: Number(stat.nlink),
        rdev: stat.rdev,
        size: Number(stat.size),
        // invariant: a block is 512 bytes for `stat`, whatever the blocks of the disk.
        takes: Number(stat.blocks) * 512,
        uid: Number(stat.uid),
        wrote: { bytes: stat.mtimeNs, file: stat.ctimeNs },
    };
}

// value: a call of `node:fs` answered: its value, or the number for why it threw.
export async function settled<Value>(
    numbered: Numbering['numbered'],
    call: () => Value,
): Promise<Answer<Value>> {
    try {
        return await Promise.resolve({ value: call() });
    } catch (error) {
        return await Promise.resolve({ errno: numbered(error) });
    }
}

// value: a call of `node:fs` that answers nothing, answered: nothing, or the number for why it threw.
export async function done(
    numbered: Numbering['numbered'],
    call: () => unknown,
): Promise<Answer<undefined>> {
    const told = await settled(numbered, call);
    return 'errno' in told ? told : { value: undefined };
}
