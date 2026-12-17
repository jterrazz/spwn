import { noFile, notOwner, twoNames } from '../../contract/errors.ts';
import type { Identity } from '../../contract/local.ts';
import { openedFile } from './named.ts';
import type { Reach } from './reach.ts';

// invariant: identify an owned regular file through the confined descriptor without reading its contents.
export async function fileIdentity(reach: Reach, name: string): Promise<Identity> {
    const [dir, base] = await reach.folder(name);
    try {
        const file = await openedFile(reach, dir, base, name);
        if (!file) {
            throw noFile.of(name);
        }
        try {
            const { dev, ino, nlink, uid } = file.stat;
            if (nlink !== 1) {
                throw twoNames.of(name);
            }
            if (uid !== reach.kernel.self.uid) {
                throw notOwner.of(name);
            }
            return { dev, ino };
        } finally {
            await reach.close(file.fd);
        }
    } finally {
        await reach.close(dir);
    }
}
