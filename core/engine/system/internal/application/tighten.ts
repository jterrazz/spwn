import { changed, link, noFile, notAFile, notOwner, twoNames } from '../../contract/errors.ts';
import type { Stat } from '../../contract/kernel.ts';
import type { Reach, Spot } from './reach.ts';

// value: the mode a name is lowered to: its owner's bits alone, a file's without the right to run it, so a file keeps
// nothing past 0600 and a folder nothing past 0700, and no bit it did not have is ever given.
function lowered(stat: Stat): number {
    const owner = Math.floor((stat.mode % 0o1000) / 0o100);
    return (stat.kind === 'file' ? owner - (owner % 2) : owner) * 0o100;
}

// invariant: what is tightened is at the name by the name it has, a file of one name or a folder, the owner's, and no
// link, judged with no link followed.
async function judged(reach: Reach, spot: Spot): Promise<Stat> {
    const numbers = reach.door.constants;
    const { base, dir, name } = spot;
    const seen = await reach.door.fstatat(dir, base, numbers.AT_SYMLINK_NOFOLLOW);
    if ('errno' in seen) {
        throw seen.errno === numbers.ENOENT ? noFile.of(name) : reach.failed(name, seen.errno);
    }
    const stat = seen.value;
    if (stat.kind === 'link') {
        throw link.of(name);
    }
    if (stat.kind !== 'file' && stat.kind !== 'folder') {
        throw notAFile.of(name);
    }
    if (stat.uid !== reach.kernel.self.uid) {
        throw notOwner.of(name);
    }
    if (stat.kind === 'file' && stat.nlink > 1) {
        throw twoNames.of(name);
    }
    if (!(await reach.exact(dir, base, name))) {
        throw noFile.of(name);
    }
    return stat;
}

// invariant: a name is tightened where it is and nowhere else: its folder reached one name at a time from the root
// with no link followed, the name judged, then opened with no link followed and without waiting, and held to what was
// judged by its device and its number; the mode is set through that descriptor, so a name swapped since is refused and
// what it names is never changed. Nothing is written when the mode is already as low.
export async function tightened(reach: Reach, name: string): Promise<void> {
    const [dir, base] = await reach.folder(name);
    try {
        const stat = await judged(reach, { base, dir, name });
        const opened = await reach.door.openat(dir, base, reach.fileFlags, 0);
        if ('errno' in opened) {
            throw await reach.refusal({ base, dir, name }, opened.errno, noFile);
        }
        try {
            const now = await reach.fstat(opened.value, name);
            if (now.dev !== stat.dev || now.ino !== stat.ino || now.kind !== stat.kind) {
                throw changed.of(name);
            }
            const mode = lowered(now);
            if (mode !== now.mode % 0o1_0000) {
                reach.sure(name, await reach.kernel.boot.fchmod(opened.value, mode));
            }
        } finally {
            await reach.close(opened.value);
        }
    } finally {
        await reach.close(dir);
    }
}
