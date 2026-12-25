import type { Files } from '../../../../engine/system/contract/files.ts';
import { progressOf } from '../../../../kernel/call/progress.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { filled, pastRoom } from '../domain/copy.ts';
import { joined } from '../domain/mac.ts';
import { folderOf } from '../domain/paths.ts';
import type { Load } from './carried.ts';
import { isFolder } from './packed.ts';

// value: the bytes free on the disk of a folder of this Mac, by its whole path; none when the system tells none.
export type Room = (context: Context, folder: string) => Promise<number | undefined>;

// value: the home a copy lands in: its files, its absolute path, and the room of its disks.
type Landing = { readonly files: Files; readonly path: string; readonly room?: Room };

// invariant: what would leave no byte free on the disk it lands on is refused before the first byte is written, by the
// room of the nearest folder above it that is there: what stands at its name stays until it has landed, so it frees none.
export async function fits(
    context: Context,
    home: Landing,
    at: string,
    wanted: number,
): Promise<void> {
    let above = folderOf(at);
    while (above !== '.' && !(await isFolder(context, home.files, above))) {
        above = folderOf(above);
    }
    const free = await home.room?.(context, above === '.' ? home.path : joined(home.path, above));
    if (free !== undefined && wanted >= free) {
        throw pastRoom(joined(home.path, at), wanted, free);
    }
}

// value: what a write of this Mac is refused with when its disk filled on the way, and nothing for any other error.
export function crowdedOut(at: string, error: unknown): Error | undefined {
    return error instanceof Error && /\bENOSPC\b/u.test(error.message) ? filled(at) : undefined;
}

// value: a file under this size is copied before a person reads how far it is.
const quiet = 16 * 1024 * 1024;

async function* told(
    context: Context,
    load: Extract<Load, { readonly folder: false }>,
): AsyncGenerator<Uint8Array> {
    const progress = progressOf(context);
    const { name, size } = load;
    progress.step(`Copy ${name}`);
    let done = 0;
    for await (const part of load.parts()) {
        yield part;
        done += part.length;
        progress.measure({ kind: 'percent', size, value: Math.floor((done / size) * 100) });
    }
}

// value: what a copy carries, a big file telling how far it is as its parts are written.
export function telling(context: Context, load: Load): Load {
    return load.folder || load.size < quiet ? load : { ...load, parts: () => told(context, load) };
}
