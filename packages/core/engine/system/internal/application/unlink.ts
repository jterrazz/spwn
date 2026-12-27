import { elsewhere, noFile, notOwner } from '../../contract/errors.ts';
import type { Reach } from './reach.ts';

// invariant: a name is taken away as a link only when it is a link of the owner's that holds the target as it is said.
export async function unlinked(reach: Reach, name: string, target: string): Promise<void> {
    const numbers = reach.door.constants;
    const [dir, base] = await reach.folder(name);
    try {
        const stat = await reach.door.fstatat(dir, base, numbers.AT_SYMLINK_NOFOLLOW);
        if ('errno' in stat) {
            throw stat.errno === numbers.ENOENT ? noFile.of(name) : reach.failed(name, stat.errno);
        }
        if (stat.value.kind !== 'link') {
            throw elsewhere.of(name);
        }
        if (stat.value.uid !== reach.kernel.self.uid) {
            throw notOwner.of(name);
        }
        if (reach.sure(name, await reach.door.readlinkat(dir, base)) !== target) {
            throw elsewhere.of(name);
        }
        reach.sure(name, await reach.door.unlinkat(dir, base, 0));
        await reach.kernel.boot.fsync(dir);
    } finally {
        await reach.close(dir);
    }
}
