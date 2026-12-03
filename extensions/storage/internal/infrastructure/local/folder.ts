import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';

import type { Images } from '../../application/gateway/images.ts';

function missing(error: unknown): boolean {
    return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

// value: the images kept in a folder of this host. It is the one place of the extension that touches the host's
// files, which the grant `host-files` declares; which folder is the configuration's to say.
export class Host implements Images {
    readonly kept = async (_context: unknown, folder: string): Promise<number> => {
        let entries;
        try {
            entries = await readdir(folder, { recursive: true, withFileTypes: true });
        } catch (error) {
            if (missing(error)) {
                return 0;
            }
            throw error;
        }
        let kept = 0;
        for (const entry of entries) {
            if (!entry.isDirectory()) {
                const stat = await lstat(join(entry.parentPath, entry.name));
                kept += stat.size;
            }
        }
        return kept;
    };
}
