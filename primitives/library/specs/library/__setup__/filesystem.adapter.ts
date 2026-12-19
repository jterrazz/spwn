import { byBytes } from '@spwn/core/kernel/call/json';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errInvalid, errNotExist } from '../../../contract/ports.ts';
import type { Filesystem, Held, Listed } from '../../../contract/ports.ts';
import { validPath } from '../../../internal/domain/filesystem.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: a tree of files in memory, Go's `fstest.MapFS`: each file by its path, every folder above one held too.
export class Mapped implements Filesystem {
    readonly files: Map<string, Uint8Array>;

    constructor(files: Readonly<Record<string, string>> = {}) {
        this.files = new Map(
            Object.entries(files).map(([name, text]) => [name, encoder.encode(text)]),
        );
    }

    readonly read = async (_context: Context, file: string): Promise<Uint8Array> => {
        if (!validPath(file)) {
            throw errInvalid;
        }
        const bytes = this.files.get(file);
        if (bytes === undefined) {
            throw errNotExist;
        }
        return await Promise.resolve(bytes);
    };

    readonly list = async (_context: Context, folder: string): Promise<readonly Listed[]> => {
        if (!validPath(folder)) {
            throw errInvalid;
        }
        const prefix = folder === '.' ? '' : `${folder}/`;
        const found = new Map<string, boolean>();
        for (const name of this.files.keys()) {
            if (name.startsWith(prefix)) {
                const [first = '', ...rest] = name.slice(prefix.length).split('/');
                found.set(first, (found.get(first) ?? false) || rest.length > 0);
            }
        }
        if (found.size === 0 && folder !== '.') {
            throw errNotExist;
        }
        return await Promise.resolve(
            [...found]
                .map(([name, isFolder]) => ({ folder: isFolder, name }))
                .toSorted((one, other) => byBytes(one.name, other.name)),
        );
    };

    readonly stat = async (context: Context, path: string): Promise<Held> => {
        if (this.files.has(path)) {
            return 'file';
        }
        await this.list(context, path);
        return 'folder';
    };

    text(file: string): string {
        return decoder.decode(this.files.get(file) ?? new Uint8Array());
    }
}
