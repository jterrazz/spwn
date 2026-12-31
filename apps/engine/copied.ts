import { errNoGit as systemNoGit } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { errNoGit } from '@spwn/primitives/library';
import type { Git } from '@spwn/primitives/library';

import { fileOf } from './shelved.ts';

// value: a run of git, a Mac with no git Spwn can use said as the Library's errNoGit.
async function said<Value>(run: () => Promise<Value>): Promise<Value> {
    try {
        return await run();
    } catch (error) {
        throw error === systemNoGit ? errNoGit : error;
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

// value: a file of the Library as `fileOf` reads it, and beside it the commit of the shared source it was read at,
// none for the owner's files and what ships.
export function pinnedOf(
    pinned: (
        context: Context,
        name: string,
    ) => Promise<readonly [ReadonlyMap<string, Uint8Array>, string]>,
    ...folders: readonly string[]
): (context: Context, name: string) => Promise<readonly [Uint8Array, boolean, string]> {
    return async (context, name) => {
        let commit = '';
        const read = fileOf(
            async (asked, written) => {
                const [files, at] = await pinned(asked, written);
                commit = at;
                return files;
            },
            ...folders,
        );
        const [raw, found] = await read(context, name);
        return found ? [raw, true, commit] : [raw, false, ''];
    };
}
