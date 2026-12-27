import { byBytes } from '@spwn/core/kernel/call/json';

import { errNotExist } from '../../../contract/ports.ts';
import type { Filesystem } from '../../../contract/ports.ts';
import { errExists, errTaken } from '../../../internal/application/gateway/gateways.ts';
import type { Followed, Source, Yours } from '../../../internal/application/gateway/gateways.ts';
import { same } from '../../../internal/domain/address.ts';
import { joined } from '../../../internal/domain/filesystem.ts';
import type { Mapped } from './filesystem.adapter.ts';

// value: the failure a broken fake answers with.
const errOnFire = new Error('the disk is on fire');

// value: the owner's files in memory, rooted at `/yours`, with the folders he names. A write to a path that holds
// anything is errExists, and the path is left as it was; broken fails every write.
export function yoursOf(
    files: Mapped,
    folders: ReadonlyMap<string, Filesystem>,
    broken: boolean,
): Yours {
    return {
        create: async (context, file, text) => {
            if (broken) {
                throw errOnFire;
            }
            const there = await files
                .stat(context, file)
                .then(() => true)
                .catch(() => false);
            if (there) {
                throw errExists;
            }
            files.files.set(file, text.slice());
        },
        createEntry: async (context, entry) => {
            if (broken) {
                throw errOnFire;
            }
            const beside = entry.beside === undefined ? [] : [entry.beside];
            const laid = [
                ...beside.map(({ data, name }) => [name, data] as const),
                ...[...entry.files].map(([at, data]) => [`${entry.folder}/${at}`, data] as const),
            ];
            const there = await files
                .stat(context, entry.folder)
                .then(() => true)
                .catch(() => false);
            if (there || laid.some(([at]) => files.files.has(at))) {
                throw errExists;
            }
            for (const [at, data] of laid) {
                files.files.set(at, data.slice());
            }
        },
        folder: async (_context, path) => {
            const named = folders.get(path);
            if (named === undefined) {
                throw errNotExist;
            }
            return await Promise.resolve(named);
        },
        tree: () => files,
        where: (file) => joined('/yours', file),
    };
}

// value: the sources followed, in memory, keyed by name; broken fails every read and write.
export function followedOf(held: readonly Source[], broken: boolean): Followed {
    const sources = new Map(held.map((one) => [one.name, one]));
    const holds = async (): Promise<void> => {
        await (broken ? Promise.reject(errOnFire) : Promise.resolve());
    };
    return {
        follow: async (_context, one) => {
            await holds();
            const before = sources.get(one.name);
            if (before !== undefined && !same(before.address, one.address)) {
                throw errTaken;
            }
            sources.set(one.name, one);
        },
        forget: async (_context, name) => {
            await holds();
            sources.delete(name);
        },
        get: async (_context, name) => {
            await holds();
            const one = sources.get(name);
            return one === undefined
                ? [{ address: '', commit: '', folder: '', name: '' }, false]
                : [one, true];
        },
        list: async () => {
            await holds();
            return [...sources.keys()].toSorted(byBytes).flatMap((name) => sources.get(name) ?? []);
        },
    };
}
