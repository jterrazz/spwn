import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed } from '../../contract/errors.ts';
import type { Seen } from '../../contract/files.ts';
import { kept } from '../domain/name.ts';
import { held, land, still } from './named.ts';
import type { Reach } from './reach.ts';

// value: what is written at a name: its bytes, whole or in parts, the mode a new file takes, and what was seen there.
type Written = {
    readonly mode: number;
    readonly parts: AsyncIterable<Uint8Array> | Uint8Array;
    readonly seen: Seen;
};

// invariant: a file is replaced whole, or left as it was: it lands beside the name first, and takes it in one rename
// that never replaces what was not seen; what did not land is taken away.
export async function written(
    reach: Reach,
    context: Context,
    name: string,
    put: Written,
): Promise<void> {
    await held(reach, context, { name, seen: put.seen }, async (spot, found) => {
        const { base, dir } = spot;
        const mode = kept(found.stat?.mode ?? 0, found.there, put.mode);
        const temporary = await land(reach, spot, put.parts, mode);
        const numbers = reach.door.constants;
        try {
            await still(reach, spot, found);
        } catch (error) {
            await reach.door.unlinkat(dir, temporary, 0);
            throw error;
        }
        const flags = found.there ? 0 : numbers.RENAME_EXCLUSIVE;
        const renamed = await reach.door.renameat(dir, temporary, base, flags);
        if ('errno' in renamed) {
            await reach.door.unlinkat(dir, temporary, 0);
            throw renamed.errno === numbers.EEXIST
                ? changed.of(name)
                : reach.failed(name, renamed.errno);
        }
        await reach.kernel.boot.fsync(dir);
    });
}
