import { hostile, taken } from '../../contract/errors.ts';
import type { Bounds } from '../../contract/files.ts';
import type { Answer } from '../../contract/kernel.ts';
import { entries } from '../domain/archive.ts';
import type { Entry } from '../domain/archive.ts';
import { clean } from '../domain/name.ts';
import { removeAt } from './discard.ts';
import type { Reach } from './reach.ts';

function failedWith(errno: number): Answer<never> {
    return { errno };
}

// invariant: an entry is made under the folder of the archive alone, each folder of its name made or opened with no
// link followed, its file created where nothing is. The first refusal is answered.
async function place(reach: Reach, dir: number, top: string, entry: Entry): Promise<Answer<undefined>> {
    const numbers = reach.door.constants;
    const folderFlags = numbers.O_RDONLY + numbers.O_DIRECTORY + numbers.O_NOFOLLOW;
    const parts = clean(`${top}/${entry.name}`);
    const first = await reach.door.openat(dir, parts[0], folderFlags, 0);
    if ('errno' in first) {
        return first;
    }
    let fd = first.value;
    try {
        for (const part of parts.slice(1, entry.folder ? parts.length : -1)) {
            const made = await reach.door.mkdirat(fd, part, 0o755);
            if ('errno' in made && made.errno !== numbers.EEXIST) {
                return made;
            }
            const next = await reach.door.openat(fd, part, folderFlags, 0);
            await reach.close(fd);
            fd = -1;
            if ('errno' in next) {
                return next;
            }
            fd = next.value;
        }
        if (entry.folder) {
            return { value: undefined };
        }
        const flags = numbers.O_WRONLY + numbers.O_CREAT + numbers.O_EXCL + numbers.O_NOFOLLOW;
        const file = await reach.door.openat(fd, parts.at(-1) ?? '', flags, entry.runs ? 0o755 : 0o644);
        if ('errno' in file) {
            return file;
        }
        for (let at = 0; at < entry.bytes.length;) {
            const wrote = await reach.kernel.boot.write(file.value, entry.bytes.subarray(at), at);
            if ('errno' in wrote) {
                await reach.close(file.value);
                return failedWith(wrote.errno);
            }
            at += wrote.value;
        }
        return await reach.door.close(file.value);
    } finally {
        if (fd !== -1) {
            await reach.close(fd);
        }
    }
}

// invariant: an archive is read whole and judged before anything is made; it lands in a folder of its own beside its
// name, which is taken in one rename that never replaces anything, so it is there whole or not at all, and what was
// made is taken away when it does not land.
export async function unpacked(reach: Reach, archive: Uint8Array, into: string, bounds: Bounds): Promise<void> {
    const read = entries(archive, into, bounds);
    const numbers = reach.door.constants;
    const [dir, base] = await reach.folder(into);
    try {
        const there = await reach.door.fstatat(dir, base, numbers.AT_SYMLINK_NOFOLLOW);
        if (!('errno' in there) || there.errno !== numbers.ENOENT) {
            throw taken.of(into);
        }
        const temporary = `.${base}.spwn-${reach.token()}`;
        reach.sure(into, await reach.door.mkdirat(dir, temporary, 0o700));
        try {
            for (const entry of read) {
                const placed = await place(reach, dir, temporary, entry);
                if ('errno' in placed) {
                    throw hostile.because(into, reach.named(placed.errno));
                }
            }
            reach.sure(into, await reach.door.fchmodat(dir, temporary, 0o755));
            const renamed = await reach.door.renameat(dir, temporary, base, numbers.RENAME_EXCLUSIVE);
            if ('errno' in renamed) {
                throw renamed.errno === numbers.EEXIST || renamed.errno === numbers.ENOTEMPTY
                    ? taken.of(into)
                    : reach.failed(into, renamed.errno);
            }
        } catch (error) {
            await removeAt(reach, dir, temporary);
            throw error;
        }
    } finally {
        await reach.close(dir);
    }
}
