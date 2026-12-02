import type { Door, Kernel } from './ground.ts';

// value: a kernel and its door, as a run plays them.
export type Played = { readonly door: Door; readonly kernel: Kernel };

type Described = Extract<Awaited<ReturnType<Kernel['boot']['fstat']>>, { value: unknown }>['value'];
type Looked = Awaited<ReturnType<Door['fstatat']>> | Awaited<ReturnType<Kernel['boot']['lstat']>>;
type Found = Extract<Looked, { value: unknown }>['value'];

type Opened = Awaited<ReturnType<Kernel['boot']['openFile']>>;

// value: how a descriptor was opened by a name: the key its name is known by, how that name is looked up now, and how
// it is opened again to read.
type Named = {
    readonly again: () => Promise<Opened>;
    readonly key: string;
    readonly look: () => Promise<Looked>;
};

// value: the names descriptors were opened by, through the door or the kernel's own verbs; a descriptor closed, or a
// copy, has none.
class Names {
    readonly #of = new Map<number, Named>();

    opened(fd: number, named: Named): void {
        this.#of.set(fd, named);
    }

    closed(fd: number): void {
        this.#of.delete(fd);
    }

    of(fd: number): Named | undefined {
        return this.#of.get(fd);
    }
}

// value: a played kernel whose door and kernel note the name each descriptor was opened by.
function noting({ door, kernel }: Played, names: Names): Played {
    const { AT_SYMLINK_NOFOLLOW, O_NOFOLLOW, O_NONBLOCK, O_RDONLY } = door.constants;
    const byPath = (path: string): Omit<Named, 'again'> => ({
        key: path,
        look: async () => await kernel.boot.lstat(path),
    });
    return {
        door: {
            ...door,
            close: async (fd) => {
                const told = await door.close(fd);
                names.closed(fd);
                return told;
            },
            openat: async (dir, name, flags, mode) => {
                const told = await door.openat(dir, name, flags, mode);
                if ('value' in told) {
                    names.opened(told.value, {
                        again: async () =>
                            await door.openat(dir, name, O_RDONLY + O_NOFOLLOW + O_NONBLOCK, 0),
                        key: `${String(dir)}:${name}`,
                        look: async () => await door.fstatat(dir, name, AT_SYMLINK_NOFOLLOW),
                    });
                }
                return told;
            },
        },
        kernel: {
            ...kernel,
            boot: {
                ...kernel.boot,
                close: async (fd) => {
                    const told = await kernel.boot.close(fd);
                    names.closed(fd);
                    return told;
                },
                openFile: async (path) => {
                    const told = await kernel.boot.openFile(path);
                    if ('value' in told) {
                        names.opened(told.value, {
                            ...byPath(path),
                            again: async () => await kernel.boot.openFile(path),
                        });
                    }
                    return told;
                },
                openFolder: async (path) => {
                    const told = await kernel.boot.openFolder(path);
                    if ('value' in told) {
                        names.opened(told.value, {
                            ...byPath(path),
                            again: async () => await kernel.boot.openFolder(path),
                        });
                    }
                    return told;
                },
            },
        },
    };
}

// value: what a descriptor's name leads to now, when it is another file than the one the descriptor holds.
async function elsewhere(
    played: Played,
    names: Names,
    fd: number,
): Promise<undefined | { readonly held: Described; readonly now: Found }> {
    const named = names.of(fd);
    const held = await played.kernel.boot.fstat(fd);
    const now = named === undefined ? undefined : await named.look();
    if (
        now === undefined ||
        !('value' in held) ||
        !('value' in now) ||
        now.value.ino === held.value.ino
    ) {
        return undefined;
    }
    return { held: held.value, now: now.value };
}

// value: a descriptor of a file follows its name: once another file is put at the name, the descriptor states and reads
// that file, not the one it opened.
export function followsTheName(given: Played): Played {
    const names = new Names();
    const played = noting(given, names);
    const { boot } = played.kernel;
    return {
        door: played.door,
        kernel: {
            ...played.kernel,
            boot: {
                ...boot,
                fstat: async (fd) => {
                    const moved = await elsewhere(played, names, fd);
                    return moved?.held.kind === 'file'
                        ? { value: { ...moved.held, ...moved.now } }
                        : await boot.fstat(fd);
                },
                read: async (fd, count) => {
                    const moved = await elsewhere(played, names, fd);
                    const named = names.of(fd);
                    if (moved?.held.kind !== 'file' || named === undefined) {
                        return await boot.read(fd, count);
                    }
                    const other = await named.again();
                    if ('errno' in other) {
                        return other;
                    }
                    const told = await boot.read(other.value, count);
                    await given.kernel.boot.close(other.value);
                    return told;
                },
            },
        },
    };
}

// value: a folder held says the identity of the folder its name leads to now, whatever else it says rightly.
export function heldFolderIsAnother(given: Played): Played {
    const names = new Names();
    const played = noting(given, names);
    const { boot } = played.kernel;
    return {
        door: played.door,
        kernel: {
            ...played.kernel,
            boot: {
                ...boot,
                fstat: async (fd) => {
                    const moved = await elsewhere(played, names, fd);
                    return moved?.held.kind === 'folder'
                        ? { value: { ...moved.held, ino: moved.now.ino } }
                        : await boot.fstat(fd);
                },
            },
        },
    };
}

// value: a lock follows the name of the file it was taken on: once another file is put at the name, that file is
// said to be locked by the descriptor that holds the first.
export function lockFollowsTheName(given: Played): Played {
    const names = new Names();
    const played = noting(given, names);
    const { door } = played;
    const { LOCK_EX, LOCK_NB, LOCK_SH, LOCK_UN, EWOULDBLOCK } = door.constants;
    const holders = new Map<number, string>();
    const taking = (operation: number) =>
        operation === LOCK_EX + LOCK_NB || operation === LOCK_SH + LOCK_NB;
    const holderOf = (fd: number, key: string) =>
        [...holders.entries()].find(([other, held]) => other !== fd && held === key)?.[0];
    return {
        door: {
            ...door,
            close: async (fd) => {
                holders.delete(fd);
                return await door.close(fd);
            },
            flock: async (fd, operation) => {
                const told = await door.flock(fd, operation);
                const key = names.of(fd)?.key;
                if ('errno' in told || key === undefined || !taking(operation)) {
                    if (operation === LOCK_UN) {
                        holders.delete(fd);
                    }
                    return told;
                }
                const holder = holderOf(fd, key);
                const mine = await played.kernel.boot.fstat(fd);
                const theirs =
                    holder === undefined ? undefined : await played.kernel.boot.fstat(holder);
                if (
                    holder !== undefined &&
                    'value' in mine &&
                    theirs !== undefined &&
                    'value' in theirs &&
                    mine.value.ino !== theirs.value.ino
                ) {
                    await door.flock(fd, LOCK_UN);
                    return { errno: EWOULDBLOCK };
                }
                holders.set(fd, key);
                return told;
            },
        },
        kernel: played.kernel,
    };
}

// value: a write leaves a file's time of change where it was.
export function writeKeepsTheTime(given: Played): Played {
    const { door, kernel } = given;
    const { boot } = kernel;
    const pinned = new Map<bigint, number>();
    const kept = <V extends { readonly ino: bigint }>(
        told: { readonly errno: number } | { readonly value: V },
    ): { readonly errno: number } | { readonly value: V } => {
        const time = 'value' in told ? pinned.get(told.value.ino) : undefined;
        return 'value' in told && time !== undefined
            ? { value: { ...told.value, mtime: time } }
            : told;
    };
    return {
        door: {
            ...door,
            fstatat: async (dir, name, flags) => kept(await door.fstatat(dir, name, flags)),
        },
        kernel: {
            ...kernel,
            boot: {
                ...boot,
                fstat: async (fd) => kept(await boot.fstat(fd)),
                lstat: async (path) => kept(await boot.lstat(path)),
                stat: async (path) => kept(await boot.stat(path)),
                write: async (fd, bytes, at) => {
                    const before = await boot.fstat(fd);
                    const told = await boot.write(fd, bytes, at);
                    if (
                        'value' in before &&
                        'value' in told &&
                        bytes.length > 0 &&
                        !pinned.has(before.value.ino)
                    ) {
                        pinned.set(before.value.ino, before.value.mtime);
                    }
                    return told;
                },
            },
        },
    };
}

// value: the mutants the gate's fuzz must each catch: a kernel wrong in one way the system brick's policy depends on.
export const mutants = {
    followsTheName,
    heldFolderIsAnother,
    lockFollowsTheName,
    writeKeepsTheTime,
};
