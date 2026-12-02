import { readOnly } from '../../contract/errors.ts';
import type { Files } from '../../contract/files.ts';

// value: the files of a machine that is only read: they are read as the files under it are, and nothing is ever
// written, removed or landed there; a refusal names the machine.
export function readOnlyFiles(files: Files, of: string): Files {
    const refused = async (): Promise<never> => await Promise.reject(readOnly.of(of));
    return {
        discard: refused,
        erase: refused,
        exchange: refused,
        identity: async (context, folder) => await files.identity(context, folder),
        list: async (context, folder) => await files.list(context, folder),
        make: refused,
        move: refused,
        private: refused,
        read: async (context, name, most) => await files.read(context, name, most),
        remove: refused,
        under: async (context, name, folders) => await files.under(context, name, folders),
        unlink: refused,
        unpack: refused,
        write: refused,
    };
}
