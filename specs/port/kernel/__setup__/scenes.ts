import {
    exclusive,
    given,
    holding,
    making,
    modes,
    neverGiven,
    plainNames,
    shared,
} from './drawing.ts';
import type { Drawing, Make, Seen } from './drawing.ts';
import type { Step } from './steps.ts';

// invariant: an open a scene makes, and the handle it was given, settled at the first step that names it, which every
// scene puts right after the open; when the open was refused, the scene's later steps on it name a handle never given,
// never another descriptor of the run.
type Opener = { readonly at: Make; readonly fd: (seen: Seen) => number };

function opener(open: Make): Opener {
    let mine = neverGiven;
    let settled: number | undefined;
    return {
        at: (seen) => {
            mine = seen.opened + 1;
            settled = undefined;
            return open(seen);
        },
        fd: (seen) => {
            settled ??= given(seen, mine);
            return settled;
        },
    };
}

function opening(name: string, flags = making, dir: (seen: Seen) => number = () => 0): Opener {
    return opener((seen) => ({ dir: dir(seen), flags, mode: 0o644, name, verb: 'openat' }));
}

// value: two names of the run's folder that are not one, nor case-twins.
function two({ draw }: Drawing): readonly [string, string] {
    const first = draw(plainNames);
    return [first, draw(plainNames.filter((each) => each !== first))];
}

const after =
    (step: Step): Make =>
    () =>
        step;

// value: a name a scene makes a file at, most often cleared first of the link, file or empty folder the run left there,
// so that the scene's open is answered with a descriptor.
function cleared({ chance }: Drawing, name: string): readonly Make[] {
    return chance(0.75)
        ? [
              after({ path: name, verb: 'boot.rm' }),
              after({ dir: 0, flags: ['AT_REMOVEDIR'], name, verb: 'unlinkat' }),
          ]
        : [];
}

function wrote(opened: Opener, text: string): Make {
    return (seen) => ({ at: 0, fd: opened.fd(seen), text, verb: 'write' });
}

function locked(opened: Opener, flags: readonly string[]): Make {
    return (seen) => ({ fd: opened.fd(seen), flags, verb: 'flock' });
}

function onHeld(opened: Opener, verb: 'close' | 'dup' | 'fstat' | 'readdir'): Make {
    return (seen) => ({ fd: opened.fd(seen), verb });
}

// value: a file of the laid tree, made in the run's folder or in a folder held, written whole, its descriptor kept open
// or closed.
function file(drawing: Drawing, name: string, text: string, folder?: Opener): readonly Make[] {
    const opened = opening(name, making, folder?.fd);
    const kept = drawing.chance(0.5);
    return [opened.at, wrote(opened, text), ...(kept ? [] : [onHeld(opened, 'close')])];
}

// value: a folder of the run's that holds a file: made, held, the file made in it through its descriptor, the
// descriptor of the folder then kept open or closed.
function filled(drawing: Drawing, name: string): readonly Make[] {
    const folder = opening(name, holding);
    return [
        after({ dir: 0, mode: 0o755, name, verb: 'mkdirat' }),
        folder.at,
        ...file(drawing, 'b', 'inside', folder),
        ...(drawing.chance(0.5) ? [onHeld(folder, 'close')] : []),
    ];
}

// invariant: every sequence starts from a laid tree, made by the kernels' own verbs so both lay it alike: a folder that
// holds a file, files of different texts, a link, and a last name that is an empty folder, a file or a link; one owner,
// the run's, until owners of their own are proven (EMULATE-KERNEL part A).
export function laid(drawing: Drawing): readonly Make[] {
    const { chance, draw } = drawing;
    const first = chance(0.7) ? filled(drawing, 'a') : file(drawing, 'a', 'hello');
    const last = draw([
        [after({ dir: 0, mode: draw([0o700, 0o755, 0o777]), name: 'x', verb: 'mkdirat' })],
        file(drawing, 'x', 'xx'),
        [after({ dir: 0, name: 'x', target: 'a', verb: 'symlinkat' })],
    ]);
    return [
        ...first,
        ...file(drawing, 'b', draw(['x', 'bb', 'hello'])),
        after({ dir: 0, name: 'c', target: draw(['b', 'a', 'a/b', 'missing']), verb: 'symlinkat' }),
        ...last,
    ];
}

// value: a file held, then replaced at its name by a rename: what the descriptor still holds, and what the name leads
// to (the lock of held.ts:159 and its check that the name still leads to the file locked).
function replaced(drawing: Drawing): readonly Make[] {
    const { chance } = drawing;
    const [kept, put] = two(drawing);
    const held = opening(kept);
    const other = opening(put);
    const again = opening(kept, ['O_NONBLOCK', 'O_RDWR', 'O_NOFOLLOW']);
    return [
        ...cleared(drawing, kept),
        ...cleared(drawing, put),
        held.at,
        wrote(held, 'old'),
        ...(chance(0.6) ? [locked(held, exclusive)] : []),
        other.at,
        wrote(other, 'new'),
        ...(chance(0.5) ? [onHeld(other, 'close')] : []),
        after({ dir: 0, flags: [], from: put, to: kept, verb: 'renameat' }),
        onHeld(held, 'fstat'),
        (seen) => ({ count: 64, fd: held.fd(seen), verb: 'read' }),
        after({ dir: 0, flags: ['AT_SYMLINK_NOFOLLOW'], name: kept, verb: 'fstatat' }),
        ...(chance(0.6) ? [again.at, locked(again, exclusive), onHeld(again, 'fstat')] : []),
    ];
}

// value: a folder that holds a name, asked to go or to be replaced (ENOTEMPTY).
function notEmpty(drawing: Drawing): readonly Make[] {
    const { draw } = drawing;
    const removal = draw<readonly Step[]>([
        [{ dir: 0, flags: ['AT_REMOVEDIR'], name: 'a', verb: 'unlinkat' }],
        [
            { dir: 0, mode: 0o755, name: 'c', verb: 'mkdirat' },
            { dir: 0, flags: [], from: 'c', to: 'a', verb: 'renameat' },
        ],
        [{ dir: 0, flags: [], from: draw(['x', 'b']), to: 'a', verb: 'renameat' }],
    ]);
    return [...filled(drawing, 'a'), ...removal.map(after)];
}

// value: one file opened twice, each open locked: the second is told the lock is busy, until the first is let go.
function busy(drawing: Drawing): readonly Make[] {
    const { chance, draw } = drawing;
    const name = draw(plainNames);
    const first = opening(name);
    const second = opening(name, ['O_NONBLOCK', draw(['O_RDONLY', 'O_RDWR']), 'O_NOFOLLOW']);
    const letGo = chance(0.5) ? [onHeld(first, 'close'), locked(second, exclusive)] : [];
    return [
        ...cleared(drawing, name),
        first.at,
        locked(first, draw([exclusive, shared])),
        second.at,
        locked(second, draw([exclusive, shared])),
        ...(chance(0.4) ? [onHeld(first, 'dup')] : []),
        ...letGo,
    ];
}

// value: a folder held, then taken away or replaced: what it lists, what it says of itself, what is made in it (the
// lock's open that answers ENOENT, held.ts:136), and what its name leads to now.
function removed(drawing: Drawing): readonly Make[] {
    const { chance, draw } = drawing;
    const [kept, other] = two(drawing);
    const held = opener(
        after(
            draw<Step>([
                { path: kept, verb: 'boot.openFolder' },
                { dir: 0, flags: holding, mode: 0, name: kept, verb: 'openat' },
            ]),
        ),
    );
    const away = draw<readonly Step[]>([
        [{ dir: 0, flags: ['AT_REMOVEDIR'], name: kept, verb: 'unlinkat' }],
        [{ path: kept, verb: 'boot.rm' }],
        [
            { dir: 0, mode: 0o700, name: other, verb: 'mkdirat' },
            { dir: 0, flags: [], from: other, to: kept, verb: 'renameat' },
        ],
    ]);
    return [
        ...cleared(drawing, kept),
        after({ dir: 0, mode: draw([0o700, 0o755]), name: kept, verb: 'mkdirat' }),
        held.at,
        chance(0.3) ? onHeld(held, 'readdir') : onHeld(held, 'fstat'),
        ...away.map(after),
        onHeld(held, 'readdir'),
        onHeld(held, 'fstat'),
        after({ dir: 0, flags: ['AT_SYMLINK_NOFOLLOW'], name: kept, verb: 'fstatat' }),
        ...(chance(0.7) ? [opening('b', making, held.fd).at] : []),
    ];
}

// value: a file stated, written, stated again: whether its time of change moved (placed.ts:96 ages a door by it).
function touched(drawing: Drawing): readonly Make[] {
    const { chance, draw } = drawing;
    const name = draw(plainNames);
    const held = opening(name);
    const text = draw(['x', 'hello']);
    const at = draw([0, 2, 9]);
    return [
        ...cleared(drawing, name),
        held.at,
        onHeld(held, 'fstat'),
        (seen) => ({ at, fd: held.fd(seen), text, verb: 'write' }),
        onHeld(held, 'fstat'),
        ...(chance(0.5) ? [after({ dir: 0, flags: [], name, verb: 'fstatat' })] : []),
    ];
}

// value: a folder given a mode, then judged by its name and through a descriptor (held.ts:24 and :86).
function judged(drawing: Drawing): readonly Make[] {
    const { draw } = drawing;
    const name = draw(plainNames);
    const held = opener(after({ path: name, verb: 'boot.openFolder' }));
    return [
        ...cleared(drawing, name),
        after({ dir: 0, mode: draw(modes), name, verb: 'mkdirat' }),
        after({ mode: draw([0o700, 0o755, 0o720, 0o702, 0o777]), path: name, verb: 'boot.chmod' }),
        after({ path: name, verb: 'boot.lstat' }),
        held.at,
        onHeld(held, 'fstat'),
    ];
}

// value: the scenes the fuzz is weighted toward: each a state the system brick's policy depends on.
export const scenes = { busy, judged, notEmpty, removed, replaced, touched };

export function scene(drawing: Drawing): readonly Make[] {
    return drawing.draw(Object.values(scenes))(drawing);
}
