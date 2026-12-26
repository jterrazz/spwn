// value: a disk, in megabytes. What is used is all that is not free, as activity's meter says it, as a Mac's
// disk is shared by volumes this one does not count.
export type Disk = {
    readonly used: number;
    readonly free: number;
    // value: the volume it was read on, by the name of its device, left out when it has none.
    readonly volume?: string;
};

const unsaid = 'the disk did not say what it holds';

function whole(word: string | undefined): number | undefined {
    return word !== undefined && /^[+-]?\d+$/u.test(word) ? Number.parseInt(word, 10) : undefined;
}

function fieldsOf(line: string): readonly string[] {
    return line.split(/\s+/u).filter((word) => word !== '');
}

// invariant: a disk is read from the last line of what `df -Pk` prints: its size and what is free, the second and
// fourth numbers, in kilobytes.
export function read(printed: string): Disk {
    const lines = printed.trim().split('\n');
    const fields = fieldsOf(lines.at(-1) ?? '');
    const all = whole(fields[1]);
    const free = whole(fields[3]);
    if (fields.length < 4 || all === undefined || free === undefined || free > all) {
        throw new Error(unsaid);
    }
    const [device = ''] = fields;
    return {
        free: Math.trunc(free / 1024),
        used: Math.trunc((all - free) / 1024),
        ...(device.startsWith('/dev/') ? { volume: device } : {}),
    };
}

// value: the folder each system's disk is read on, by the system its facts name. A Mac's is the volume its data is on,
// never its root, which is the sealed volume of the system and holds no file the owner writes, as activity's meter
// reads it.
const volumes: ReadonlyMap<string, string> = new Map([
    ['linux', '/'],
    ['macos', '/System/Volumes/Data'],
]);

// invariant: the folder of the disk of the system a machine said, and none for a system neither Linux nor a Mac.
export function volume(said: string): readonly [string, boolean] {
    const at = volumes.get(said.trim());
    return at === undefined ? ['', false] : [at, true];
}

// invariant: a disk is nearly full when less than the given percentage of it is free.
export function nearlyFull(disk: Disk, percent: number): boolean {
    return disk.free * 100 < (disk.used + disk.free) * percent;
}

// value: a folder of a machine's home that its tool rebuilds: the plugin it is the cache of, what goes when it is
// freed, and where it is, from the home.
export type Cache = {
    readonly plugin: string;
    readonly goes: string;
    readonly folder: string;
};

// value: the caches a machine's home may hold, in the order the page lists them. Docker's are its engine's, read by
// no folder, and Homebrew's sit under a root the program names only for its own leaf, so neither has one here yet.
export const caches: readonly Cache[] = [
    { folder: 'Library/Developer/Xcode/DerivedData', goes: 'derived data', plugin: 'xcode' },
    { folder: '.npm/_cacache', goes: 'npm cache', plugin: 'npm' },
    { folder: '.cache', goes: 'the whole .cache', plugin: 'every program' },
];

// value: what one read of a folder's size said: its megabytes, that it is not there, that it could not be read, or
// that it was not said within the bound.
export type Sized = number;

export const absent: Sized = -1;
export const unread: Sized = -2;
export const slow: Sized = -3;

// value: a size as a person reads it before the folder goes; one that is not known is said so.
export function sizeSaid(measured: Sized): string {
    if (measured === slow) {
        return 'its size took too long to measure';
    }
    return measured < 0 ? 'its size could not be measured' : `${String(measured)} MB`;
}

// invariant: `du` is asked in English, since its words alone tell a folder not there from one not read.
export function sizing(folder: string): readonly [string, ...(readonly string[])] {
    return ['/usr/bin/env', 'LC_ALL=C', '/usr/bin/du', '-skPx', folder];
}

const sized = /^\d+\t/mu;

// invariant: megabytes are whole, and a file that takes any space counts for one.
export function megabytes(bytes: number): number {
    return Math.trunc((bytes + 1024 * 1024 - 1) / (1024 * 1024));
}

// invariant: a folder is sized from what `du -skP` printed, what it said on its errors and how it ended: the kilobytes
// its first line opens with, counted in whole megabytes. A folder is absent only when du says it is not there, with no
// size beside; every other answer is unread, never a size nor an absence: a Mac's du ends 1 and prints nothing of a
// folder it cannot read, and one that sized the folder and lost a path under it is unread too.
export function size(exit: number, printed: string, errors: string): Sized {
    if (exit !== 0) {
        return errors.includes('No such file or directory') && !sized.test(printed)
            ? absent
            : unread;
    }
    const first = printed.trim().split('\n')[0] ?? '';
    const kilobytes = whole(fieldsOf(first)[0]);
    if (kilobytes === undefined || kilobytes < 0) {
        return unread;
    }
    return megabytes(kilobytes * 1024);
}

// invariant: a path below a home is named from it by parts that are each a name: never empty, absolute or climbing.
export function relative(at: string): boolean {
    return at !== '' && at.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

// invariant: a whole path is the root, or the root followed by a path below it.
export function rooted(at: string): boolean {
    return at === '/' || (at.startsWith('/') && relative(at.slice(1)));
}

// invariant: a home is the one line a machine printed for it, a whole path already clean; anything else names none.
export function home(printed: string): readonly [string, boolean] {
    const named = printed.endsWith('\n') ? printed.slice(0, -1) : printed;
    if (named === '' || named.includes('\n') || !rooted(named)) {
        return ['', false];
    }
    return [named, true];
}
