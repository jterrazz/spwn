import { createHash } from 'node:crypto';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import {
    changed,
    interrupted,
    noFile,
    notAFile,
    notOwner,
    openFolder,
    tooLarge,
    twoNames,
} from '../../contract/errors.ts';
import { keptAfter } from '../../contract/files.ts';
import type { Read, Seen } from '../../contract/files.ts';
import type { Described } from '../../contract/kernel.ts';
import type { Reach, Spot } from './reach.ts';

// value: the most bytes of a file a write reads again to hold it against what was seen.
export const mostHeld = 64 * 1_048_576;

// value: how often a folder another holds is tried again, in milliseconds.
const retried = 10;

// value: what is seen of the bytes of a file there.
export function saw(data: Uint8Array): Seen {
    return { sum: createHash('sha256').update(data).digest('hex'), there: true };
}

// invariant: what is there is what was seen: both absent, or both there with the same bytes.
export function same(seen: Seen, there: boolean, data: Uint8Array): boolean {
    if (!there || !seen.there) {
        return there === seen.there;
    }
    return saw(data).sum === seen.sum;
}

// value: a file opened under its folder for reading, never through a link and never waiting on a pipe, and what it
// is; nothing when no file is there.
export type Opened = { readonly fd: number; readonly stat: Described };

export async function openedFile(
    reach: Reach,
    dir: number,
    base: string,
    name: string,
): Promise<Opened | undefined> {
    const numbers = reach.door.constants;
    const told = await reach.door.openat(dir, base, reach.fileFlags, 0);
    if ('errno' in told) {
        if (told.errno === numbers.ENOENT) {
            return undefined;
        }
        throw await reach.refusal({ base, dir, name }, told.errno, noFile);
    }
    const fd = told.value;
    try {
        const stat = await reach.fstat(fd, name);
        if (stat.kind !== 'file') {
            throw notAFile.of(name);
        }
        if (!(await reach.exact(dir, base, name))) {
            await reach.close(fd);
            return undefined;
        }
        return { fd, stat };
    } catch (error) {
        await reach.close(fd);
        throw error;
    }
}

// value: the bytes of a descriptor read whole, and their sum.
export type Whole = { readonly bytes: Uint8Array; readonly sum: string };

// value: how many bytes of a descriptor were read, and their sum.
type Counted = { readonly sum: string; readonly total: number };

// invariant: the bytes of a descriptor are read from where its last read left, at most `most`, one chunk at a time,
// each chunk summed as it comes and handed on: no sum of a whole file is made in one step, so a large file never holds
// the engine's one thread longer than a chunk takes.
async function chunked(
    reach: Reach,
    place: { readonly fd: number; readonly most: number; readonly name: string },
    each: (chunk: Uint8Array) => void,
): Promise<Counted> {
    const { fd, most, name } = place;
    const sum = createHash('sha256');
    let total = 0;
    while (total < most) {
        const chunk = reach.sure(
            name,
            await reach.kernel.boot.read(fd, Math.min(most - total, 1_048_576)),
        );
        if (chunk.length === 0) {
            break;
        }
        sum.update(chunk);
        each(chunk);
        total += chunk.length;
    }
    return { sum: sum.digest('hex'), total };
}

export async function readAll(
    reach: Reach,
    fd: number,
    most: number,
    name: string,
): Promise<Whole> {
    const parts: Uint8Array[] = [];
    const { sum, total } = await chunked(reach, { fd, most, name }, (chunk) => {
        parts.push(chunk);
    });
    const whole = new Uint8Array(total);
    let at = 0;
    for (const part of parts) {
        whole.set(part, at);
        at += part.length;
    }
    return { bytes: whole, sum };
}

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

// value: where bytes are written: the place in the file the first of them goes, and the name said.
export type Place = { readonly at: number; readonly name: string };

// value: bytes written whole through a descriptor from a place in its file.
export async function writeAll(
    reach: Reach,
    fd: number,
    data: Uint8Array,
    place: Place,
): Promise<void> {
    for (let done = 0; done < data.length;) {
        done += reach.sure(
            place.name,
            await reach.kernel.boot.write(fd, data.subarray(done), place.at + done),
        );
    }
}

// invariant: a folder another holds is waited on until it is let go or the context is done, never past it.
export async function hold(
    reach: Reach,
    context: Context,
    dir: number,
    name: string,
): Promise<void> {
    const numbers = reach.door.constants;
    for (;;) {
        const told = await reach.door.flock(dir, numbers.LOCK_EX + numbers.LOCK_NB);
        if ('value' in told) {
            return;
        }
        if (told.errno !== numbers.EWOULDBLOCK) {
            throw reach.failed(name, told.errno);
        }
        if (context.signal.aborted) {
            throw interrupted.because(name, 'the context is done');
        }
        await reach.kernel.clock.timer(reach.kernel.clock.now() + retried, context.signal);
        if (context.signal.aborted) {
            throw interrupted.because(name, 'the context is done');
        }
    }
}

// invariant: a folder written in is the owner's and closed to others.
export function ownFolder(reach: Reach, folder: Described, name: string): void {
    if (folder.uid !== reach.kernel.self.uid) {
        throw notOwner.of(name);
    }
    if (Math.floor(folder.mode / 0o2) % 2 === 1) {
        throw openFolder.of(name);
    }
}

// value: what was found at a name a write or a removal holds: whether a file was there, what it was, and its bytes.
export type Found = {
    readonly data: Uint8Array;
    readonly stat: Described | undefined;
    readonly there: boolean;
};

// value: a name, and what was seen of the file it names, which a write or a removal holds against what is there.
export type Against = { readonly name: string; readonly seen: Seen };

// invariant: a write or a removal holds its folder, by a lock on the folder itself that leaves no file, from the read
// that holds what is there against what was seen to the rename; the folder must be the owner's and closed to others,
// and what is there a plain file of one name, the owner's.
export async function held(
    reach: Reach,
    context: Context,
    against: Against,
    act: (spot: Spot, found: Found) => Promise<void>,
): Promise<void> {
    const { name, seen } = against;
    const [dir, base] = await reach.folder(name);
    try {
        ownFolder(reach, await reach.fstat(dir, name), name);
        await hold(reach, context, dir, name);
        try {
            const file = await openedFile(reach, dir, base, name);
            let data: Uint8Array = new Uint8Array();
            if (file !== undefined) {
                try {
                    const whole = await readAll(reach, file.fd, mostHeld + 1, name);
                    data = whole.bytes;
                } finally {
                    await reach.close(file.fd);
                }
                if (file.stat.nlink > 1) {
                    throw twoNames.of(name);
                }
                if (file.stat.uid !== reach.kernel.self.uid) {
                    throw notOwner.of(name);
                }
            }
            if (!same(seen, file !== undefined, data)) {
                throw changed.of(name);
            }
            await act({ base, dir, name }, { data, stat: file?.stat, there: file !== undefined });
        } finally {
            await reach.door.flock(dir, reach.door.constants.LOCK_UN);
        }
    } finally {
        await reach.close(dir);
    }
}

// invariant: what is at the name when the write lands is the file that was held: the same file, or still nothing.
export async function still(reach: Reach, spot: Spot, found: Found): Promise<void> {
    const now = await reach.door.fstatat(
        spot.dir,
        spot.base,
        reach.door.constants.AT_SYMLINK_NOFOLLOW,
    );
    if (!found.there && 'errno' in now && now.errno === reach.door.constants.ENOENT) {
        return;
    }
    if (
        !found.there ||
        'errno' in now ||
        now.value.dev !== found.stat?.dev ||
        now.value.ino !== found.stat.ino
    ) {
        throw changed.of(spot.name);
    }
}

// invariant: the bytes are written whole to a new file of its own beside the name, at its mode, flushed; it answers
// the name of that file, which nothing else can hold, and a file written in part is taken away.
export async function land(
    reach: Reach,
    spot: Spot,
    data: Uint8Array,
    mode: number,
): Promise<string> {
    const { base, dir, name } = spot;
    const numbers = reach.door.constants;
    const temporary = `.${base}.spwn-${reach.token()}`;
    const flags = numbers.O_WRONLY + numbers.O_CREAT + numbers.O_EXCL + numbers.O_NOFOLLOW;
    const fd = reach.sure(name, await reach.door.openat(dir, temporary, flags, mode));
    try {
        await writeAll(reach, fd, data, { at: 0, name });
        reach.sure(name, await reach.kernel.boot.fchmod(fd, mode));
        reach.sure(name, await reach.kernel.boot.fsync(fd));
    } catch (error) {
        await reach.close(fd);
        await reach.door.unlinkat(dir, temporary, 0);
        throw error;
    }
    const closed = await reach.door.close(fd);
    if ('errno' in closed) {
        await reach.door.unlinkat(dir, temporary, 0);
        throw reach.failed(name, closed.errno);
    }
    return temporary;
}

export async function readFile(reach: Reach, name: string, most: number): Promise<Read> {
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
            const data = await readAll(reach, file.fd, most + 1, name);
            if (data.bytes.length > most) {
                throw tooLarge.of(name);
            }
            return {
                bytes: data.bytes,
                owner: file.stat.uid,
                seen: { sum: data.sum, there: true },
            };
        } finally {
            await reach.close(file.fd);
        }
    } finally {
        await reach.close(dir);
    }
}
