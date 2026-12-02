import { closeSync, constants, fstatSync, lstatSync, openSync, statSync } from 'node:fs';
import type { BigIntStats } from 'node:fs';
import { join } from 'node:path';

import type { Found, Place } from '../../../../../contract/memory.ts';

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
        mode: Number(stat.mode & 0o7777n),
        nlink: Number(stat.nlink),
        size: Number(stat.size),
        uid: Number(stat.uid),
    };
}

function code(error: unknown): string {
    return error instanceof Error && 'code' in error ? String(error.code) : '';
}

// value: the place of a memory as a proof holds it, over the files of this system: the folder, judged by its identity
// when it was held, and the path the database opens a name under, which is the folder's own unless a proof names
// another, as an engine that works in a folder it does not hold would.
export function placeOf(folder: string, path = folder): Place {
    const identity = statSync(folder, { bigint: true });
    return {
        at: async (name) => {
            try {
                return await Promise.resolve(found(lstatSync(join(folder, name), { bigint: true })));
            } catch (error) {
                if (code(error) === 'ENOENT') {
                    return undefined;
                }
                throw error;
            }
        },
        here: async () => {
            const now = statSync(path, { bigint: true, throwIfNoEntry: false });
            return await Promise.resolve(
                now !== undefined && now.dev === identity.dev && now.ino === identity.ino,
            );
        },
        made: async (name) => {
            let fd: number;
            try {
                fd = openSync(
                    join(folder, name),
                    constants.O_RDWR | constants.O_CREAT | constants.O_NOFOLLOW,
                    0o600,
                );
            } catch (error) {
                if (code(error) === 'ELOOP') {
                    return 'link';
                }
                throw error;
            }
            try {
                return await Promise.resolve(found(fstatSync(fd, { bigint: true })));
            } finally {
                closeSync(fd);
            }
        },
        path,
        uid: process.getuid?.() ?? -1,
    };
}
