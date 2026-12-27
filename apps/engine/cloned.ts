import {
    clone as cloneOf,
    errForeign as systemForeign,
    errNoGit as systemNoGit,
} from '@spwn/core/engine/system';
import type { Judge } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { errForeign, errNoGit } from '@spwn/primitives/library';
import type { Clone, Git } from '@spwn/primitives/library';

import { fileOf } from './shelved.ts';

// value: a judge that refuses every clone, for a program handed none: what stands anywhere is no folder of its user.
const unjudged: Omit<Judge, 'refused'> = {
    real: async (path) => await Promise.resolve(path),
    stand: async () => await Promise.resolve({ kind: 'other', mode: 0, uid: -1 }),
    uid: -1,
};

// value: a run of git, a clone the system refuses as a link, another user's or written by others said as the Library's
// errForeign, and a Mac with no git Spwn can use as its errNoGit.
async function said<Value>(run: () => Promise<Value>): Promise<Value> {
    try {
        return await run();
    } catch (error) {
        if (error === systemNoGit) {
            throw errNoGit;
        }
        throw error === systemForeign ? errForeign : error;
    }
}

// value: git in the copies as the Library asks for it, its failures in the Library's words.
export function copiesFor(typed: Git): Git {
    return {
        checkout: async (context, copy, commit) => {
            await said(async () => {
                await typed.checkout(context, copy, commit);
            });
        },
        clone: async (context, address, into) => {
            await said(async () => {
                await typed.clone(context, address, into);
            });
        },
        changed: async (context, copy, from, to) =>
            await said(async () => await typed.changed(context, copy, from, to)),
        fetch: async (context, address, copy) =>
            await said(async () => await typed.fetch(context, address, copy)),
        head: async (context, copy) => await said(async () => await typed.head(context, copy)),
        status: async (context, copy) => await said(async () => await typed.status(context, copy)),
    };
}

// invariant: git in a clone the owner keeps reaches the Library as the system's read-only typed program, found where
// the program finds git, judged by the judge the program is handed, none refusing every clone, and never in a clone
// that lies under the folder of the data of this program or of any of its channels, where copies are checked out and
// cleaned, by its path or by its real path.
export function cloneFor(grounds: {
    readonly channels?: readonly string[] | undefined;
    readonly data: string;
    readonly home: string;
    readonly judged?: Omit<Judge, 'refused'> | undefined;
    readonly path: string;
    readonly programs: Runner;
}): Clone {
    const typed = cloneOf(grounds.programs, grounds.path, grounds.home, {
        ...(grounds.judged ?? unjudged),
        refused:
            grounds.data === ''
                ? ['/']
                : [grounds.data, ...(grounds.channels ?? []).filter((one) => one !== '')],
    });
    return {
        blob: async (context, clone, object) =>
            await said(async () => await typed.blob(context, clone, object)),
        entries: async (context, clone, commit, folder) =>
            await said(async () => await typed.entries(context, clone, commit, folder)),
        head: async (context, clone) => await said(async () => await typed.head(context, clone)),
        origin: async (context, clone) =>
            await said(async () => await typed.origin(context, clone)),
    };
}

// value: a file of the Library as `fileOf` reads it, and beside it the commit of the shared source it was read at,
// none for the owner's files and what ships.
export function pinnedOf(
    pinned: (
        context: Context,
        name: string,
    ) => Promise<readonly [ReadonlyMap<string, Uint8Array>, string, string]>,
    ...folders: readonly string[]
): (context: Context, name: string) => Promise<readonly [Uint8Array, boolean, string, string]> {
    return async (context, name) => {
        let [commit, origin] = ['', ''];
        const read = fileOf(
            async (asked, written) => {
                const [files, at, from] = await pinned(asked, written);
                [commit, origin] = [at, from];
                return files;
            },
            ...folders,
        );
        const [raw, found] = await read(context, name);
        return found ? [raw, true, commit, origin] : [raw, false, '', ''];
    };
}
