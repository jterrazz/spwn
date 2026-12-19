import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errNotExist } from '../../../contract/ports.ts';
import type { Filesystem } from '../../../contract/ports.ts';
import { errUnreachable } from '../../../internal/application/gateway/gateways.ts';
import type { Copies as Copying } from '../../../internal/application/gateway/gateways.ts';
import type { Address } from '../../../internal/domain/address.ts';
import { sub } from '../../../internal/domain/filesystem.ts';
import type { Mapped } from './filesystem.adapter.ts';

// value: one commit of a repository a fake can reach: its id, the files it holds and which of them changed.
export type Commit = {
    readonly changed: readonly string[];
    readonly files: Mapped;
    readonly id: string;
};

// value: the copies of the shared sources, in memory. An address no repository answers is errUnreachable, and the
// copy held under the name is kept as it was; a copy is read only at the commit it is held at.
export class Copies implements Copying {
    readonly held = new Map<string, Commit>();
    readonly reachable = new Map<string, readonly Commit[]>();

    readonly fetch = async (_context: Context, name: string, address: Address): Promise<string> => {
        const last = (this.reachable.get(address) ?? []).at(-1);
        if (last === undefined) {
            throw errUnreachable;
        }
        this.held.set(name, last);
        return await Promise.resolve(last.id);
    };

    readonly changed = async (
        _context: Context,
        name: string,
        from: string,
        to: string,
    ): Promise<readonly string[]> =>
        await Promise.resolve(from === to ? [] : [...(this.held.get(name)?.changed ?? [])]);

    readonly tree = async (
        _context: Context,
        name: string,
        folder: string,
        commit: string,
    ): Promise<Filesystem> => {
        const copy = this.held.get(name);
        if (copy === undefined) {
            throw errNotExist;
        }
        if (copy.id !== commit) {
            throw new Error(`${name} is held at ${copy.id}, not at ${commit}`);
        }
        return await Promise.resolve(folder === '' ? copy.files : sub(copy.files, folder));
    };
}
