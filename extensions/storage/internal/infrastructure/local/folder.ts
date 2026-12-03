import type { Context } from '@spwn/core/extension';
import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';

import type { Images } from '../../application/gateway/images.ts';

function missing(error: unknown): boolean {
    return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

// invariant: a path is sized as it is, never through a link: a folder is walked one listing at a time, each name in it
// looked at with no link followed, so a link is counted as the link and never walked, whether it leads out of the
// folder or back into it; the walk stops when the context it is asked in ends.
async function sized(context: Context, path: string): Promise<number> {
    context.signal.throwIfAborted();
    const found = await lstat(path);
    if (!found.isDirectory()) {
        return found.size;
    }
    let kept = 0;
    for (const name of await readdir(path)) {
        kept += await sized(context, join(path, name));
    }
    return kept;
}

// value: the images kept in a folder of this host. It is the one place of the extension that touches the host's
// files, which the grant `host-files` declares; which folder is the configuration's to say.
export class Host implements Images {
    readonly kept = async (context: Context, folder: string): Promise<number> => {
        try {
            return await sized(context, folder);
        } catch (error) {
            if (missing(error)) {
                return 0;
            }
            throw error;
        }
    };
}
