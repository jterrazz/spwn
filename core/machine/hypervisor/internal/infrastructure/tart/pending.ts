import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { anImage } from '../../../contract/hypervisor.ts';
import { unguarded } from '../../../contract/modes.ts';
import { absent, nothing, withoutCancel } from './said.ts';

const directory = 'pending-boots';

// invariant: the inventory alone is enough to bar another dispatch. A name never authorizes
// stopping a guest. An unreadable inventory is not an empty inventory.
export async function outstanding(context: Context, files: Files): Promise<readonly string[]> {
    let names: readonly string[];
    try {
        names = await files.list(context, directory);
    } catch (error) {
        if (absent(error)) {
            return [];
        }
        throw error;
    }
    if (!names.every(anImage)) {
        throw unguarded.of('inspect the damaged pending-boots folder before starting a guest');
    }
    return names;
}

export async function reserve(
    context: Context,
    files: Files | undefined,
    name: string,
    privateRun: boolean,
): Promise<(() => Promise<void>) | undefined> {
    if (!files) {
        return undefined;
    }
    const names = await outstanding(context, files);
    if (names.includes(name)) {
        throw unguarded.of(
            `${name}: inspect the guest and its pending-boots record before another start`,
        );
    }
    if (!privateRun) {
        return undefined;
    }
    if (!anImage(name)) {
        throw unguarded.of(name);
    }
    const token = crypto.randomUUID();
    const path = `${directory}/${name}`;
    await files.make(context, directory);
    await files.write(context, path, {
        data: new TextEncoder().encode(token),
        mode: 0o600,
        seen: nothing,
    });
    const read = await files.read(context, path, 64);
    if (new TextDecoder().decode(read.bytes) !== token) {
        throw unguarded.of(name);
    }
    return async () => {
        await files.remove(withoutCancel(context), path, read.seen);
    };
}
