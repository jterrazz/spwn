import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errForeign } from '../../../contract/ports.ts';
import type { Clone, Filesystem } from '../../../contract/ports.ts';
import { errMoved } from '../../../internal/application/gateway/gateways.ts';
import type { Clones as Reading } from '../../../internal/application/gateway/gateways.ts';
import { sub } from '../../../internal/domain/filesystem.ts';
import type { Mapped } from './filesystem.adapter.ts';

// value: a clone the owner keeps, in memory: its origin, the commit its HEAD names, each commit's files, how many
// files of its work tree differ from HEAD, and whether it is another user's.
export type Kept = {
    commits: ReadonlyMap<string, Mapped>;
    dirty: number;
    foreign: boolean;
    head: string;
    origin: string;
};

// value: the clones the owner keeps, in memory, by their paths: one there is none at is no clone, and one that is
// another user's is errForeign before anything of it is read; a clone is read only while its HEAD is the commit asked.
export class Clones implements Reading {
    readonly held = new Map<string, Kept>();

    readonly head = async (_context: Context, clone: string): Promise<string> =>
        await Promise.resolve(this.#kept(clone).head);

    readonly origin = async (_context: Context, clone: string): Promise<string> =>
        await Promise.resolve(this.#kept(clone).origin);

    readonly dirty = async (_context: Context, clone: string): Promise<number> =>
        await Promise.resolve(this.#kept(clone).dirty);

    readonly changed = async (
        _context: Context,
        clone: string,
        from: string,
        to: string,
    ): Promise<readonly string[]> => {
        const kept = this.#kept(clone);
        const [before, after] = [kept.commits.get(from), kept.commits.get(to)];
        const paths = new Set([...(before?.files.keys() ?? []), ...(after?.files.keys() ?? [])]);
        return await Promise.resolve(
            [...paths].filter((one) => before?.text(one) !== after?.text(one)).toSorted(),
        );
    };

    readonly tree = async (
        _context: Context,
        clone: string,
        folder: string,
        commit: string,
    ): Promise<Filesystem> => {
        const kept = this.#kept(clone);
        const files = kept.commits.get(commit);
        if (kept.head !== commit) {
            throw errMoved;
        }
        if (files === undefined) {
            throw new Error(`${clone} holds no commit ${commit}`);
        }
        return await Promise.resolve(folder === '' ? files : sub(files, folder));
    };

    #kept(clone: string): Kept {
        const kept = this.held.get(clone);
        if (kept === undefined) {
            throw new Error(`${clone} is no clone`);
        }
        if (kept.foreign) {
            throw errForeign;
        }
        return kept;
    }
}

// value: git in a clone that no proof reaches: any run of it fails the proof.
export const unreached: Clone = {
    blob: async () => await Promise.reject(new Error('no clone is read')),
    dirty: async () => await Promise.reject(new Error('no clone is read')),
    entries: async () => await Promise.reject(new Error('no clone is read')),
    head: async () => await Promise.reject(new Error('no clone is read')),
    origin: async () => await Promise.reject(new Error('no clone is read')),
};
