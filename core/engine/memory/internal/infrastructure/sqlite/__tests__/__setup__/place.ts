import {
    closeSync,
    constants,
    fstatSync,
    fsyncSync,
    lstatSync,
    openSync,
    renameSync,
    statSync,
    unlinkSync,
} from 'node:fs';
import type { BigIntStats } from 'node:fs';
import { join } from 'node:path';

import type { Found, Place } from '../../../../../contract/memory.ts';

// value: the stamp the proofs open a memory with, as a build of one shape; and the stamp of a build of another.
export const ours = 7;
export const theirs = 8;

function kindOf(stat: BigIntStats): Found['kind'] {
    if (stat.isFile()) {
        return 'file';
    }
    if (stat.isDirectory()) {
        return 'folder';
    }
    if (stat.isSymbolicLink()) {
        return 'link';
    }
    return stat.isSocket() ? 'socket' : 'other';
}

function found(stat: BigIntStats): Found {
    return {
        dev: stat.dev,
        ino: stat.ino,
        kind: kindOf(stat),
        mode: Number(stat.mode % 0o1_0000n),
        nlink: Number(stat.nlink),
        size: Number(stat.size),
        uid: Number(stat.uid),
    };
}

function code(error: unknown): string {
    return error instanceof Error && 'code' in error ? String(error.code) : '';
}

// value: what stands at a path, read with no link followed, or nothing.
function standing(path: string): Found | undefined {
    try {
        return found(lstatSync(path, { bigint: true }));
    } catch (error) {
        if (code(error) !== 'ENOENT') {
            throw error;
        }
    }
    return undefined;
}

// value: the file at a path, opened to write with no link followed and made at 0600 when missing, then closed.
function opened(path: string): 'link' | Found {
    let fd: number;
    try {
        fd = openSync(path, constants.O_RDWR + constants.O_CREAT + constants.O_NOFOLLOW, 0o600);
    } catch (error) {
        if (code(error) === 'ELOOP') {
            return 'link';
        }
        throw error;
    }
    try {
        return found(fstatSync(fd, { bigint: true }));
    } finally {
        closeSync(fd);
    }
}

// value: the place of a memory as a proof holds it, over the files of this system: the folder, judged by its identity
// when it was held, and the path the database opens a name under, which is the folder's own unless a proof names
// another, as an engine that works in a folder it does not hold would.
export function placeOf(folder: string, path = folder): Place {
    const identity = statSync(folder, { bigint: true });
    return {
        at: async (name) => await Promise.resolve(standing(join(folder, name))),
        here: async () => {
            const now = statSync(path, { bigint: true, throwIfNoEntry: false });
            return await Promise.resolve(now?.dev === identity.dev && now.ino === identity.ino);
        },
        made: async (name) => await Promise.resolve(opened(join(folder, name))),
        moved: async (from, to) => {
            renameSync(join(folder, from), join(folder, to));
            await Promise.resolve();
        },
        path,
        removed: async (name) => {
            unlinkSync(join(folder, name));
            await Promise.resolve();
        },
        synced: async () => {
            const fd = openSync(folder, constants.O_RDONLY);
            try {
                fsyncSync(fd);
            } finally {
                closeSync(fd);
            }
            await Promise.resolve();
        },
        uid: process.getuid?.() ?? -1,
    };
}
