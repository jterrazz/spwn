import {
    checked,
    closable,
    drawingOf,
    handleOf,
    modes,
    names,
    pathOf,
    targets,
    texts,
} from './drawing.ts';
import type { Drawing, Make, Seen } from './drawing.ts';
import { laid, scene } from './scenes.ts';
import type { Step } from './steps.ts';

export type { Seen } from './drawing.ts';

// value: the gate's seeds, the same on every run, and the length of each seed's sequence, its laid tree included.
export const gateSeeds = { count: 400, first: 1 };
export const longest = 40;

// value: how often a drawn turn plays a scene rather than one verb.
const sceneOdds = 0.35;

const accesses = [['O_RDONLY'], ['O_WRONLY'], ['O_RDWR']];
const extras = [
    [],
    ['O_NOFOLLOW'],
    ['O_DIRECTORY'],
    ['O_DIRECTORY', 'O_NOFOLLOW'],
    ['O_APPEND'],
    ['O_CREAT', 'O_NOFOLLOW'],
    ['O_CREAT', 'O_EXCL', 'O_NOFOLLOW'],
    ['O_CREAT'],
];
const locks = [['LOCK_EX', 'LOCK_NB'], ['LOCK_SH', 'LOCK_NB'], ['LOCK_UN'], ['LOCK_EX']];

interface Place {
    readonly dir: number;
    readonly fd: number;
    readonly name: string;
    readonly shut: number;
}

function inFolders(drawing: Drawing, { dir, name }: Place): readonly (() => Step)[] {
    const { draw } = drawing;
    const open = (): Step => ({
        dir,
        flags: ['O_NONBLOCK', ...draw(accesses), ...draw(extras)],
        mode: draw(modes),
        name,
        verb: 'openat',
    });
    const make = (): Step => ({ dir, mode: draw(modes), name, verb: 'mkdirat' });
    const symlink = (): Step => ({ dir, name, target: draw(targets), verb: 'symlinkat' });
    return [
        open,
        open,
        make,
        make,
        symlink,
        symlink,
        () => ({
            dir,
            flags: draw([[], ['AT_SYMLINK_NOFOLLOW']]),
            name: pathOf(drawing),
            verb: 'fstatat',
        }),
        () => ({ dir, flags: draw([[], ['AT_REMOVEDIR']]), name, verb: 'unlinkat' }),
        () => ({
            dir,
            flags: draw([[], [], ['RENAME_EXCLUSIVE'], ['RENAME_SWAP']]),
            from: name,
            to: draw(names),
            verb: 'renameat',
        }),
        () => ({ dir, mode: draw(modes), name, verb: 'fchmodat' }),
        () => ({ dir, name, verb: 'readlinkat' }),
        () => ({ dir, from: name, to: draw(names), verb: 'linkat' }),
    ];
}

function onDescriptors({ draw }: Drawing, { fd, shut }: Place): readonly (() => Step)[] {
    return [
        () => ({ fd: shut, verb: 'close' }),
        () => ({ fd, verb: 'dup' }),
        () => ({ fd, verb: 'readdir' }),
        () => ({ fd, flags: draw(locks), verb: 'flock' }),
        () => ({ count: draw([0, 3, 64]), fd, verb: 'read' }),
        () => ({ at: draw([0, 2, 9]), fd, text: draw(texts), verb: 'write' }),
        () => ({ fd, verb: 'fstat' }),
        () => ({ fd, mode: draw(modes), verb: 'fchmod' }),
        () => ({ fd, verb: 'fsync' }),
    ];
}

function onPaths(drawing: Drawing): readonly (() => Step)[] {
    const { draw } = drawing;
    const path = (): string => pathOf(drawing);
    return [
        () => ({ path: path(), verb: 'boot.lstat' }),
        () => ({ path: path(), verb: 'boot.stat' }),
        () => ({ mode: draw(modes), path: path(), verb: 'boot.mkdir' }),
        () => ({ path: path(), verb: 'boot.rm' }),
        () => ({ path: path(), verb: 'boot.openFolder' }),
        () => ({ path: path(), verb: 'boot.openFile' }),
        () => ({ path: path(), verb: 'boot.readdir' }),
        () => ({ path: path(), verb: 'boot.realpath' }),
        () => ({ mode: draw(modes), path: path(), verb: 'boot.chmod' }),
        () => ({ mode: draw(modes), path: path(), verb: 'boot.openExclusive' }),
    ];
}

// invariant: a verb drawn alone names its folder by the run's own most of the time, and its descriptor among those the
// run holds open, as `handleOf` says.
function single(drawing: Drawing, seen: Seen): Step {
    const { chance, draw } = drawing;
    const place: Place = {
        dir: chance(0.7) ? 0 : handleOf(drawing, seen),
        fd: handleOf(drawing, seen),
        name: draw(names),
        shut: closable(drawing, seen),
    };
    return draw([
        ...inFolders(drawing, place),
        ...onDescriptors(drawing, place),
        ...onPaths(drawing),
    ])();
}

// value: what a seed draws, one step at a time from what the run has seen: first its laid tree, then turns that are a
// scene or a verb alone; the same steps for the same seed and the same answers, on every host.
export type Drawer = (seen: Seen) => Step;

export function drawerOf(seed: number): Drawer {
    const drawing = drawingOf(seed);
    const queue: Make[] = [...laid(drawing)];
    return (seen) => {
        if (queue.length === 0) {
            queue.push(
                ...(drawing.chance(sceneOdds)
                    ? scene(drawing)
                    : [(now: Seen) => single(drawing, now)]),
            );
        }
        const make = queue.shift();
        if (make === undefined) {
            throw new Error('a scene of no step');
        }
        return checked(make(seen));
    };
}
