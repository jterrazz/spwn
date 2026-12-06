import { noFile, tooLarge, twoNames } from '../../contract/errors.ts';
import { keptAfter } from '../../contract/files.ts';
import type { Seen } from '../../contract/files.ts';
import type { Described } from '../../contract/kernel.ts';
import { chunked } from './chunked.ts';
import { openedFile } from './named.ts';
import type { Reach } from './reach.ts';

// value: a sum the door took of a file, and what the file was when it was taken.
export type Kept = { readonly stat: Described; readonly sum: string };

// value: how many sums the door keeps, the one kept first let go first.
const keptMost = 16;

// invariant: a file is still the one whose sum was kept only when everything the system says of it is as it was: its
// device and number, its length, its owner, its mode, its count of names, and both its times of change.
function alike(one: Described, other: Described): boolean {
    return (
        one.dev === other.dev &&
        one.ino === other.ino &&
        one.size === other.size &&
        one.uid === other.uid &&
        one.mode === other.mode &&
        one.nlink === other.nlink &&
        one.mtime === other.mtime &&
        one.ctime === other.ctime
    );
}

// invariant: a sum is kept only when the file did not change while it was read, and its last change was older than
// `keptAfter` before the read began: any change after that start is said at a later time of change, which the system
// alone sets, so a sum kept is never given for bytes it was not taken of.
function keep(kept: Map<string, Kept>, name: string, began: number, taken: Kept): void {
    if (taken.stat.ctime >= BigInt(began - keptAfter) * 1_000_000n) {
        return;
    }
    if (kept.size >= keptMost) {
        const first = kept.keys().next();
        if (first.done !== true) {
            kept.delete(first.value);
        }
    }
    kept.set(name, taken);
}

// value: the sum of a file as `read` would see it, reached and refused as `read` reaches and refuses it, its bytes
// never kept: the sum kept for the name while the file is still the one it was taken of, else the bytes summed again.
export async function seenFile(
    reach: Reach,
    kept: Map<string, Kept>,
    name: string,
    most: number,
): Promise<Seen> {
    const began = reach.kernel.clock.now();
    const [dir, base] = await reach.folder(name);
    try {
        const file = await openedFile(reach, dir, base, name);
        if (file === undefined) {
            throw noFile.of(name);
        }
        try {
            if (file.stat.nlink > 1) {
                throw twoNames.of(name);
            }
            if (file.stat.size > most) {
                throw tooLarge.of(name);
            }
            const known = kept.get(name);
            if (known !== undefined && alike(known.stat, file.stat)) {
                return { sum: known.sum, there: true };
            }
            kept.delete(name);
            const { sum, total } = await chunked(
                reach,
                { fd: file.fd, most: most + 1, name },
                () => undefined,
            );
            if (total > most) {
                throw tooLarge.of(name);
            }
            const after = await reach.fstat(file.fd, name);
            if (alike(file.stat, after)) {
                keep(kept, name, began, { stat: after, sum });
            }
            return { sum, there: true };
        } finally {
            await reach.close(file.fd);
        }
    } finally {
        await reach.close(dir);
    }
}
