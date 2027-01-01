import { byBytes } from '@spwn/core/kernel/call/json';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errMeanwhile, errNotExist } from '../../contract/ports.ts';
import type { Filesystem } from '../../contract/ports.ts';
import { errExists, errTaken } from '../../internal/application/gateway/gateways.ts';
import type {
    Folders,
    Followed,
    Place,
    Source,
    Yours,
} from '../../internal/application/gateway/gateways.ts';
import { joined } from '../../internal/domain/filesystem.ts';
import type { Mapped } from './filesystem.adapter.ts';

// value: the failure a broken fake answers with.
const errOnFire = new Error('the disk is on fire');

// value: a folder of this Mac in memory, rooted at a path. A write to a path that holds anything is errExists, and the
// path is left as it was; broken fails every write.
export function placeOf(files: Mapped, root: string, broken = false): Place {
    const stands = async (context: Context, path: string): Promise<boolean> =>
        await files
            .stat(context, path)
            .then(() => true)
            .catch(() => false);
    return {
        create: async (context, file, text) => {
            if (broken) {
                throw errOnFire;
            }
            if (await stands(context, file)) {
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
            if ((await stands(context, entry.folder)) || laid.some(([at]) => files.files.has(at))) {
                throw errExists;
            }
            for (const [at, data] of laid) {
                files.files.set(at, data.slice());
            }
        },
        replace: async (_context, file, { data, was }) => {
            if (broken) {
                throw errOnFire;
            }
            if (files.text(file) !== new TextDecoder().decode(was)) {
                throw errMeanwhile;
            }
            files.files.set(file, data.slice());
            await Promise.resolve();
        },
        tree: () => files,
        writable: async () => await Promise.resolve(true),
        where: (file) => joined(root, file),
        written: async (_context, file) => await Promise.resolve(dates.get(file)),
    };
}

// value: when the files in memory were written: none says it.
const dates: ReadonlyMap<string, string> = new Map();

// value: the owner's files in memory, rooted at `/yours`, with the folders he names.
export function yoursOf(
    files: Mapped,
    folders: ReadonlyMap<string, Filesystem>,
    broken: boolean,
): Yours {
    return {
        ...placeOf(files, '/yours', broken),
        folder: async (_context, path) => {
            const named = folders.get(path);
            if (named === undefined) {
                throw errNotExist;
            }
            return await Promise.resolve(named);
        },
    };
}

// value: the folders of this Mac in memory, by their paths: one there is none at is errNotExist, and one held as an
// error fails with it.
export function foldersOf(held: Readonly<Record<string, Error | Mapped>> = {}): Folders {
    const at = (path: string): Mapped => {
        const one = held[path];
        if (one === undefined) {
            throw errNotExist;
        }
        if (one instanceof Error) {
            throw one;
        }
        return one;
    };
    return {
        place: async (path) => await Promise.resolve(placeOf(at(path), path)),
        real: async (path) => {
            at(path);
            return await Promise.resolve(path);
        },
    };
}

function whereOf(one: Source): string {
    return 'path' in one ? one.path : one.address;
}

// value: the sources followed, in memory, keyed by name; broken fails every read and write.
export function followedOf(held: readonly Source[], broken: boolean): Followed {
    const sources = new Map(held.map((one) => [one.name, one]));
    const holds = async (): Promise<void> => {
        await (broken ? Promise.reject(errOnFire) : Promise.resolve());
    };
    return {
        follow: async (_context, one, gone) => {
            await holds();
            const before = sources.get(one.name);
            if (
                before !== undefined &&
                whereOf(before) !== whereOf(one) &&
                whereOf(before) !== gone
            ) {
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
            return [one, one !== undefined];
        },
        list: async () => {
            await holds();
            return [...sources.keys()].toSorted(byBytes).flatMap((name) => sources.get(name) ?? []);
        },
    };
}
