import type { Files } from '../fs/files.ts';
import type { Numbers } from './numbers.ts';

// value: what the kernel says of a file, as the contract of the system brick types it: a pipe is of a kind the
// contract calls `other`.
export interface Stat {
    readonly dev: bigint;
    readonly ino: bigint;
    readonly kind: 'file' | 'folder' | 'link' | 'other' | 'socket';
    readonly mode: number;
    readonly nlink: number;
    readonly size: number;
    readonly uid: number;
}

export type Described = Stat & {
    readonly ctime: bigint;
    readonly mtime: number;
    readonly rdev: bigint;
};

// value: how many nanoseconds a tick of the machine's clock is, which counts in milliseconds.
const tickNs = 1_000_000n;

// value: the one device every file of the machine is on.
const device = 1n;

// value: how long a folder is said to be: a block on Linux, and on Darwin a size that grows with its names.
function folderSize(files: Files, entries: number): number {
    return files.state.system === 'linux' ? 4096 : 64 + 32 * entries;
}

// invariant: a file's change is said at the tick its bytes or names last changed; its mode, its owner and its count of
// names are said beside it, so no change the machine models goes unseen by one who holds a file to what it said.
export function stated(files: Files, numbers: Numbers, inode: number): Described {
    const node = files.inode(inode);
    const kinds = {
        fifo: { kind: 'other', type: numbers.S_IFIFO },
        file: { kind: 'file', type: numbers.S_IFREG },
        folder: { kind: 'folder', type: numbers.S_IFDIR },
        link: { kind: 'link', type: numbers.S_IFLNK },
        socket: { kind: 'socket', type: numbers.S_IFSOCK },
    } as const;
    const { kind, type } = kinds[node.kind];
    const size =
        node.kind === 'folder'
            ? folderSize(files, Object.keys(node.entries).length)
            : node.kind === 'link'
              ? new TextEncoder().encode(node.target).length
              : node.bytes.length;
    return {
        ctime: BigInt(node.mtime) * tickNs,
        dev: device,
        ino: BigInt(inode),
        kind,
        mode: type + node.perm,
        mtime: node.mtime,
        nlink: files.links(inode),
        rdev: 0n,
        size,
        uid: node.uid,
    };
}
