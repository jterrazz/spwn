import type { Door, Kernel } from '../../../contract/kernel.ts';
import type { Identity, Locked, Shared } from '../../../contract/local.ts';

// value: whether a name of the folder still leads to the file read, with no link followed.
async function still(door: Door, folder: number, name: string, stat: Identity): Promise<boolean> {
    const named = await door.fstatat(folder, name, door.constants.AT_SYMLINK_NOFOLLOW);
    return 'value' in named && named.value.dev === stat.dev && named.value.ino === stat.ino;
}

const lockTries = 8;

// invariant: an open that makes the lock where no name was may answer ENOENT on macOS while another start makes the
// same name in the same folder; the folder is held by its descriptor and is still there, so the open is asked again, a
// bounded number of times, and only the last answer is told.
async function lockOpened(
    door: Door,
    folder: number,
    name: string,
): Promise<Awaited<ReturnType<Door['openat']>>> {
    const { constants: numbers } = door;
    const flags = numbers.O_RDWR + numbers.O_CREAT + numbers.O_NOFOLLOW;
    let told = await door.openat(folder, name, flags, 0o600);
    for (
        let tries = 1;
        tries < lockTries && 'errno' in told && told.errno === numbers.ENOENT;
        tries += 1
    ) {
        told = await door.openat(folder, name, flags, 0o600);
    }
    return told;
}

// value: the most bytes of a lock read as its holder's mark.
const markBytes = 64;

// value: the most bytes of a longer mark an engine before left, a refusal of a few hundred bytes, written over when a
// value: shorter mark replaces it: what a refused engine leaves is one line well under it.
const leftBytes = 64 << 10;

// value: the mark the holder of a lock wrote in it, its ends cut; empty when it wrote none or it cannot be read.
async function markOf(kernel: Kernel, fd: number): Promise<string> {
    const read = await kernel.boot.read(fd, markBytes);
    return 'value' in read ? new TextDecoder().decode(read.value).trim() : '';
}

// invariant: the mark is written from the start of the lock through the descriptor that holds it, and what the lock
// held past it, a longer mark of an engine before, a refusal of several hundred bytes included, is written over with
// ends of line up to `leftBytes`, so the lock reads as this mark alone and nothing of the refusal is left behind
// (PREVIEW-FIX, the preview of 2026-12-06's finding 5): a lock made new holds the mark to the byte. What the system
// refuses is answered as a sentence, and the lock is left taken.
async function marked(
    kernel: Kernel,
    lock: { readonly fd: number; readonly named: string },
    text: string,
): Promise<string | undefined> {
    const was = await kernel.boot.fstat(lock.fd);
    if ('errno' in was) {
        return `${lock.named}: ${kernel.named(was.errno)}`;
    }
    const mark = new TextEncoder().encode(text);
    const length = Math.max(mark.length, Math.min(was.value.size, leftBytes));
    const whole = new Uint8Array(length).fill(0x0a);
    whole.set(mark);
    const wrote = await kernel.boot.write(lock.fd, whole, 0);
    if ('errno' in wrote) {
        return `${lock.named}: ${kernel.named(wrote.errno)}`;
    }
    return wrote.value === whole.length ? undefined : `${lock.named}: written in part`;
}

// invariant: the lock is a file of the folder opened through its descriptor, made at 0600 when it is not there and
// never through a link, and taken only when it is a regular file of its user's with one name; it is taken exclusive
// without waiting, so a second engine is told `busy` at once, with the mark its holder wrote, and its descriptor is
// held until it is let go. Once taken, the name must still lead to the file locked, a name swapped during the take is
// refused and the lock let go, and it is handed to the kernel, which lets it go synchronously if the process exits
// first.
export async function locked(
    kernel: Kernel,
    door: Door,
    where: { readonly folder: number; readonly name: string; readonly state: string },
): Promise<Locked> {
    const { folder, name, state } = where;
    const { constants: numbers } = door;
    const told = await lockOpened(door, folder, name);
    if ('errno' in told) {
        return {
            refused:
                told.errno === numbers.ELOOP
                    ? `refused: ${state}/${name} is a link`
                    : `refused: ${state}/${name} cannot be opened: errno ${String(told.errno)}`,
        };
    }
    const fd = told.value;
    const stat = await kernel.boot.fstat(fd);
    if (
        'errno' in stat ||
        stat.value.kind !== 'file' ||
        stat.value.uid !== kernel.self.uid ||
        stat.value.nlink !== 1
    ) {
        await door.close(fd);
        return { refused: `refused: ${state}/${name} is not a lock of its own` };
    }
    const taken = await door.flock(fd, numbers.LOCK_EX + numbers.LOCK_NB);
    if ('errno' in taken) {
        const holder = taken.errno === numbers.EWOULDBLOCK ? await markOf(kernel, fd) : '';
        await door.close(fd);
        return taken.errno === numbers.EWOULDBLOCK
            ? { busy: true, holder }
            : {
                  refused: `refused: ${state}/${name} cannot be locked: errno ${String(taken.errno)}`,
              };
    }
    kernel.self.releaseAtExit({ fd });
    const release = async (): Promise<void> => {
        await door.flock(fd, numbers.LOCK_UN);
        await door.close(fd);
    };
    if (!(await still(door, folder, name, stat.value))) {
        await release();
        return { refused: `refused: ${state}/${name} was swapped while it was taken` };
    }
    return {
        mark: async (text) => await marked(kernel, { fd, named: `${state}/${name}` }, text),
        release,
    };
}

// invariant: a reader's lock is a file of the folder opened through its descriptor, read-only, with no link followed,
// and made never: nothing at its name is no lock, and nothing is made. It is taken only when it is a regular file of
// its user's with one name, shared without waiting, so any number of readers hold it at once and a writer holding it
// tells the reader `busy` at once, with the mark that writer wrote. Once taken, the name must still lead to the file
// locked, and it is handed to the kernel, which lets it go if the process exits first.
export async function shared(
    kernel: Kernel,
    door: Door,
    where: { readonly folder: number; readonly name: string; readonly state: string },
): Promise<Shared> {
    const { folder, name, state } = where;
    const { constants: numbers } = door;
    const told = await door.openat(folder, name, numbers.O_RDONLY + numbers.O_NOFOLLOW, 0);
    if ('errno' in told) {
        if (told.errno === numbers.ENOENT) {
            return { absent: true };
        }
        return {
            refused:
                told.errno === numbers.ELOOP
                    ? `refused: ${state}/${name} is a link`
                    : `refused: ${state}/${name} cannot be opened: errno ${String(told.errno)}`,
        };
    }
    const fd = told.value;
    const stat = await kernel.boot.fstat(fd);
    if (
        'errno' in stat ||
        stat.value.kind !== 'file' ||
        stat.value.uid !== kernel.self.uid ||
        stat.value.nlink !== 1
    ) {
        await door.close(fd);
        return { refused: `refused: ${state}/${name} is not a lock of its own` };
    }
    const taken = await door.flock(fd, numbers.LOCK_SH + numbers.LOCK_NB);
    if ('errno' in taken) {
        const holder = taken.errno === numbers.EWOULDBLOCK ? await markOf(kernel, fd) : '';
        await door.close(fd);
        return taken.errno === numbers.EWOULDBLOCK
            ? { busy: true, holder }
            : {
                  refused: `refused: ${state}/${name} cannot be locked: errno ${String(taken.errno)}`,
              };
    }
    kernel.self.releaseAtExit({ fd });
    const release = async (): Promise<void> => {
        await door.flock(fd, numbers.LOCK_UN);
        await door.close(fd);
    };
    if (!(await still(door, folder, name, stat.value))) {
        await release();
        return { refused: `refused: ${state}/${name} was swapped while it was taken` };
    }
    return { release };
}
