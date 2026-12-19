import type { Files } from './files.ts';
import type { Actor, Found, Inode } from './inodes.ts';
import { pathKnown } from './names.ts';
import { refuse } from './refusal.ts';

interface Walking {
    readonly actor: Actor;
    found: Found;
    followed: number;
    readonly follow: boolean;
    readonly steps: string[];
}

function through(files: Files, walking: Walking, target: string, folder: number): void {
    walking.followed += 1;
    if (walking.followed > (files.caseless ? 32 : 40)) {
        refuse('ELOOP');
    }
    const steps = target.split('/');
    if (target.startsWith('/')) {
        steps.shift();
        walking.found = { folder: files.state.root, inode: files.state.root, name: '/' };
    } else {
        walking.found = { folder, inode: folder, name: '.' };
    }
    walking.steps.unshift(...steps);
}

function entered(files: Files, walking: Walking, at: Inode, step: string): void {
    const folder = walking.found.inode;
    const name = files.held(at, step) ?? refuse('ENOENT');
    const inode = at.entries[name] ?? refuse('ENOENT');
    const child = files.looked(inode, name);
    if (child.kind === 'link' && (walking.steps.length > 0 || walking.follow)) {
        files.unsticky(folder, 'a link followed');
        through(files, walking, child.target, folder);
        return;
    }
    walking.found = { folder, inode, name };
}

function stepped(files: Files, walking: Walking): void {
    const step = walking.steps.shift() ?? '';
    const at = files.inode(walking.found.inode);
    if (at.kind !== 'folder') {
        refuse('ENOTDIR');
    }
    if (step === '') {
        return;
    }
    if (!files.may(walking.found.inode, walking.actor, 1)) {
        refuse('EACCES');
    }
    if (step === '.') {
        return;
    }
    if (step === '..') {
        walking.found = { folder: at.parent, inode: at.parent, name: '..' };
        return;
    }
    entered(files, walking, at, step);
}

// invariant: a path walks from a folder, or from `/` when it starts there: an empty step or `.` stays, `..` climbs,
// every folder walked through is searched with leave to enter it, and a link is followed on the way, at the end when
// asked or when a separator follows it, and refused with ELOOP past the system's count.
export function walked(
    files: Files,
    start: number,
    path: string,
    how: { readonly actor: Actor; readonly follow: boolean },
): Found {
    pathKnown(path);
    const rooted = path.startsWith('/');
    const from = rooted ? files.state.root : start;
    const walking: Walking = {
        ...how,
        found: { folder: from, inode: from, name: '.' },
        followed: 0,
        steps: path.split('/'),
    };
    if (rooted) {
        walking.steps.shift();
    }
    while (walking.steps.length > 0) {
        stepped(files, walking);
    }
    return walking.found;
}
