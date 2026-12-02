import { refuse } from '../fs/refusal.ts';
import { bits, entry } from './checks.ts';
import { openat } from './open.ts';
import { took } from './way.ts';
import type { Doorway } from './way.ts';

// invariant: the owner alone, or root, sets a file's mode, of its nine low bits alone.
export function chmodded(way: Doorway, inode: number, mode: number): void {
    const node = way.files.inode(inode);
    if (way.actor.uid !== 0 && node.uid !== way.actor.uid) {
        refuse('EPERM');
    }
    node.perm = mode;
}

export function fchmodat(way: Doorway, dir: number, written: string, mode: number): void {
    const name = entry(written);
    const perm = bits(mode);
    const { numbers } = way;
    const flags = numbers.O_RDONLY + numbers.O_NOFOLLOW + numbers.O_NONBLOCK;
    const fd = openat(way, dir, name, { flags, mode: 0 });
    const { inode } = way.descriptors.description(fd);
    try {
        chmodded(way, inode, perm);
        took(way, 'done');
    } finally {
        way.descriptors.close(fd);
    }
}
