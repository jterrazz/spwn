import {
    chmodSync,
    closeSync,
    fstatSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    openSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
    writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    constants,
    fchdir,
    fchmodat,
    flock,
    fstatat,
    getsid,
    mkdirat,
    openat,
    peercred,
    readdir,
    readlinkat,
    renameat,
    unlinkat,
} from '../door.ts';
import type { Answer } from '../door.ts';

let root = '';
let dir = -1;
let opened: number[] = [];

function at(name: string): string {
    return join(root, 'held', name);
}

function descriptor(answer: Answer<number>): number {
    const fd = 'value' in answer ? answer.value : -1;
    opened.push(fd);
    return fd;
}

function doors(metafile: string): readonly string[] {
    const meta: unknown = JSON.parse(readFileSync(metafile, 'utf8'));
    const inputs: unknown =
        typeof meta === 'object' && meta !== null ? Reflect.get(meta, 'inputs') : undefined;
    return Object.keys(typeof inputs === 'object' && inputs !== null ? inputs : {})
        .filter((input) => input.endsWith('.door'))
        .map((input) => basename(input));
}

function kind(mode: number): number {
    return mode - (mode % 0o1_0000);
}

function permissions(name: string): number {
    return statSync(at(name)).mode % 0o1000;
}

const noLink = (): number => constants.O_RDONLY + constants.O_NOFOLLOW + constants.O_NONBLOCK;
const folder = (): number => constants.O_RDONLY + constants.O_DIRECTORY;

// value: the ground every test stands on: a folder of its own under the system's temporary one, holding `held`, the
// folder held open, with a file, a folder, and a link to each.
function ground(): void {
    const made = mkdtempSync(join(tmpdir(), 'door-'));
    root = realpathSync(made);
    mkdirSync(at(''));
    opened = [];
    dir = descriptor({ value: openSync(at(''), folder()) });
    writeFileSync(at('real'), 'real');
    chmodSync(at('real'), 0o644);
    mkdirSync(at('folder'));
    writeFileSync(at('folder/inner'), 'inner');
    symlinkSync('real', at('link'));
    symlinkSync('folder', at('way'));
}

afterEach(() => {
    for (const fd of opened.filter((each) => each >= 0)) {
        closeSync(fd);
    }
    rmSync(root, { force: true, recursive: true });
});

describe('door', () => {
    test('a link is never followed when a name is opened with no link followed', () => {
        // Given - a file, a folder, and a link to each, under one folder held open
        ground();
        const real = descriptor(openat(dir, 'real', noLink(), 0));
        const told = {
            link: openat(dir, 'link', noLink(), 0),
            real: fstatSync(real).isFile(),
            way: openat(dir, 'way', noLink() + constants.O_DIRECTORY, 0),
        };

        // Then - the link to the file is refused as a link, the link to the folder is refused, the file is opened
        expect(told.link).toStrictEqual({ errno: constants.ELOOP });
        expect([constants.ELOOP, constants.ENOTDIR]).toContain(
            'errno' in told.way ? told.way.errno : 0,
        );
        expect(told.real).toBe(true);
    });

    test('a name is one step from the folder held open', () => {
        // Given - names that are more than one step: a path, a path from the root, nothing, a name cut by a zero byte
        ground();
        const paths = ['folder/inner', '/etc/hosts', '', 'fold\u0000er', '../held/real'];
        const beyond = ['.', '..', 'folder/new', join(root, 'new')];
        const make =
            constants.O_WRONLY + constants.O_CREAT + constants.O_EXCL + constants.O_NOFOLLOW;

        // Then - none is opened, and none is made, unlinked, changed or read as a link
        const refused = [
            ...paths.map((name) => openat(dir, name, constants.O_RDONLY, 0)),
            ...beyond.flatMap((name) => [
                openat(dir, name, make, 0o600),
                mkdirat(dir, name, 0o700),
                unlinkat(dir, name, 0),
                fchmodat(dir, name, 0o600),
                readlinkat(dir, name),
            ]),
        ];
        expect(refused).toStrictEqual(refused.map(() => ({ errno: constants.EINVAL })));
        expect([
            readdirSync(at('')).toSorted(),
            readdirSync(at('folder')),
            readdirSync(root),
        ]).toStrictEqual([['folder', 'link', 'real', 'way'], ['inner'], ['held']]);
    });

    test('a file is made, written and read through the descriptor the door answers', () => {
        // Given - a file made under the folder held open, where nothing was, and written through its descriptor
        ground();
        const make =
            constants.O_WRONLY + constants.O_CREAT + constants.O_EXCL + constants.O_NOFOLLOW;
        const made = descriptor(openat(dir, 'made', make, 0o600));
        writeSync(made, 'made');

        // Then - it is there with its bytes and its mode, and a second making of it is refused
        expect([readFileSync(at('made'), 'utf8'), permissions('made')]).toStrictEqual([
            'made',
            0o600,
        ]);
        expect(openat(dir, 'made', make, 0o600)).toStrictEqual({ errno: constants.EEXIST });
    });

    test('a file is never made through a link', () => {
        // Given - a link under the folder held open that names a place outside it where nothing is yet
        ground();
        symlinkSync(join(root, 'out'), at('dangling'));
        const make = constants.O_WRONLY + constants.O_CREAT;
        const told = [
            openat(dir, 'dangling', make, 0o600),
            openat(dir, 'dangling', make + constants.O_EXCL, 0o600),
            openat(dir, 'dangling', make + constants.O_NOFOLLOW, 0o600),
        ];

        // Then - making with a link followed is refused, the link is refused as a link, and nothing is made outside
        expect(told).toStrictEqual([
            { errno: constants.EINVAL },
            { errno: constants.EINVAL },
            { errno: constants.ELOOP },
        ]);
        expect(readdirSync(root)).toStrictEqual(['held']);
    });

    test('a name that is no text is refused, never read as another name', () => {
        // Given - a file whose name ends in the mark of a character that could not be read, and half a character
        ground();
        writeFileSync(at(`a${String.fromCodePoint(0xff_fd)}`), 'other');
        const half = `a${String.fromCodePoint(0xd8_00)}`;
        const told = [
            openat(dir, half, constants.O_RDONLY, 0),
            fstatat(dir, half, 0),
            readlinkat(dir, half),
            renameat(dir, 'real', half, 0),
            unlinkat(dir, half, 0),
        ];

        // Then - a name holding the half is refused as no text, and the file it would have been read as is untouched
        expect(told).toStrictEqual(told.map(() => ({ errno: constants.EILSEQ })));
        expect(readdirSync(at('')).toSorted()).toStrictEqual([
            `a${String.fromCodePoint(0xff_fd)}`,
            'folder',
            'link',
            'real',
            'way',
        ]);
    });

    test('a stat says what a name is, and follows a link only when asked', () => {
        // Given - the stat of a link itself, of what it names, and of the file by its own name
        ground();
        const itself = fstatat(dir, 'link', constants.AT_SYMLINK_NOFOLLOW);
        const named = fstatat(dir, 'link', 0);
        const real = fstatat(dir, 'real', constants.AT_SYMLINK_NOFOLLOW);
        const node = lstatSync(at('real'), { bigint: true });

        // Then - the link is a link, what it names is the file, and the file is what node says it is
        expect('value' in itself && kind(itself.value.mode)).toBe(constants.S_IFLNK);
        expect(named).toStrictEqual(real);
        expect(real).toStrictEqual({
            value: {
                dev: node.dev,
                ino: node.ino,
                mode: Number(node.mode),
                nlink: 1,
                size: 4,
                uid: process.getuid?.() ?? -1,
            },
        });
        expect([
            fstatat(dir, 'absent', 0),
            fstatat(dir, at('real'), 0),
            fstatat(dir, 'real', constants.AT_REMOVEDIR),
        ]).toStrictEqual([
            { errno: constants.ENOENT },
            { errno: constants.EINVAL },
            { errno: constants.EINVAL },
        ]);
    });

    test('a folder is listed by its names, from the descriptor that holds it', () => {
        // Given - the folder held open, listed twice, and a file listed as if it were one
        ground();
        const listed = [readdir(dir), readdir(dir)].map((names) =>
            'value' in names ? names.value.toSorted() : names,
        );
        const real = descriptor(openat(dir, 'real', constants.O_RDONLY, 0));
        const file = readdir(real);

        // Then - both listings hold every name and neither of the two every folder has; a file lists nothing
        expect(listed).toStrictEqual([
            ['folder', 'link', 'real', 'way'],
            ['folder', 'link', 'real', 'way'],
        ]);
        expect(file).toStrictEqual({ errno: constants.ENOTDIR });
    });

    test('a lock another holds is an answer, never a wait', () => {
        // Given - the folder opened twice from itself, and locked through the first
        ground();
        const one = descriptor(openat(dir, '.', folder(), 0));
        const other = descriptor(openat(dir, '.', folder(), 0));
        const exclusive = constants.LOCK_EX + constants.LOCK_NB;
        const held = flock(one, exclusive);

        // Then - the second is told the lock is held, a lock that would wait is refused, and a lock let go is taken
        expect([held, flock(other, exclusive), flock(other, constants.LOCK_EX)]).toStrictEqual([
            { value: undefined },
            { errno: constants.EWOULDBLOCK },
            { errno: constants.EINVAL },
        ]);
        expect([flock(one, constants.LOCK_UN), flock(other, exclusive)]).toStrictEqual([
            { value: undefined },
            { value: undefined },
        ]);
    });

    test('a mode is changed through no link, a link is read, and a name is taken away without following it', () => {
        // Given - a mode asked of a link and of the file it names
        ground();
        const through = fchmodat(dir, 'link', 0o600);
        const before = permissions('real');
        const changed = fchmodat(dir, 'real', 0o600);

        // Then - the link is refused and the file left as it was, then the file alone is changed
        expect([through, before, changed, permissions('real')]).toStrictEqual([
            { errno: constants.ELOOP },
            0o644,
            { value: undefined },
            0o600,
        ]);

        // Then - the link says what it names, goes by its own name, and the file it named stays
        expect([
            readlinkat(dir, 'link'),
            readlinkat(dir, 'real'),
            unlinkat(dir, 'link', 0),
        ]).toStrictEqual([{ value: 'real' }, { errno: constants.EINVAL }, { value: undefined }]);
        expect(readFileSync(at('real'), 'utf8')).toBe('real');
        expect([
            mkdirat(dir, 'empty', 0o700),
            unlinkat(dir, 'empty', constants.AT_REMOVEDIR),
            unlinkat(dir, 'empty', constants.AT_REMOVEDIR),
        ]).toStrictEqual([{ value: undefined }, { value: undefined }, { errno: constants.ENOENT }]);
    });

    test('the session is read, and a folder is entered by its descriptor alone', () => {
        // Given - the folder this process works in, held open, then the held folder entered by its descriptor
        ground();
        const came = descriptor({ value: openSync('.', folder()) });
        const real = descriptor(openat(dir, 'real', constants.O_RDONLY, 0));
        const entered = fchdir(dir);
        const worked = process.cwd();
        const back = fchdir(came);

        // Then - the process worked in the folder held open and is back where it came from; a file is no folder
        expect([entered, worked, back]).toStrictEqual([
            { value: undefined },
            at(''),
            { value: undefined },
        ]);
        expect(fchdir(real)).toStrictEqual({ errno: constants.ENOTDIR });
        expect(getsid(0)).toStrictEqual(getsid(process.pid));
        expect('value' in getsid(0)).toBe(true);
    });

    test('a plain rename replaces, between two names of the folder held open', () => {
        // Given - a file renamed onto another under the folder held open
        ground();
        writeFileSync(at('new'), 'new');
        const renamed = renameat(dir, 'new', 'real', 0);

        // Then - the name holds what came, the old name is gone, and a way of renaming the door does not know is refused
        expect([
            renamed,
            readFileSync(at('real'), 'utf8'),
            readdirSync(at('')).includes('new'),
        ]).toStrictEqual([{ value: undefined }, 'new', false]);
        expect(renameat(dir, 'real', 'other', 64)).toStrictEqual({ errno: constants.EINVAL });
    });

    test('the peer is asked of a local socket alone, by a whole descriptor', () => {
        // Given - the folder held open, which is no socket, and numbers no descriptor has
        ground();
        const given = [dir, Number.NaN, 0.5, -1, 2 ** 31, Number.POSITIVE_INFINITY];

        // Then - the folder is refused by the kernel, and each number before the kernel is asked
        expect(given.map((socket) => peercred(socket))).toStrictEqual([
            { errno: constants.ENOTSOCK },
            ...given.slice(1).map(() => ({ errno: constants.EINVAL })),
        ]);
    });

    test('a compiled program carries the door of its system alone, and the door works from inside it', () => {
        // Given - a program that goes through the door, compiled into one file in a folder away from the tree
        ground();
        const program = join(root, 'program');
        const entry = fileURLToPath(new URL('__fixtures__/program.ts', import.meta.url));
        const build = Bun.spawnSync([
            process.execPath,
            'build',
            '--compile',
            `--metafile=${program}.json`,
            `--outfile=${program}`,
            entry,
        ]);
        const run = Bun.spawnSync([program, at('')], { cwd: root, env: {} });
        const system = process.platform === 'darwin' ? 'darwin-arm64' : 'linux-arm64';

        // Then - it was built from the one door of this system, and with an empty environment it lists and is refused
        expect([build.exitCode, doors(`${program}.json`)]).toStrictEqual([0, [`${system}.door`]]);
        expect([run.stdout.toString(), run.stderr.toString(), run.exitCode]).toStrictEqual([
            `${process.platform}: the folder holds folder,link,real,way; the link is refused as a link\n`,
            '',
            0,
        ]);
    });
});
