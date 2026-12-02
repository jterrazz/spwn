import { observe } from '../__setup__/observe.ts';
import { traceOf } from '../__setup__/trace.ts';

// value: what strace printed of a run rooted at /r: make, a split call, a probe, a written file read back, a listing,
// git's own reads, a stray read of `.git`, an installed package, a file outside the tree and a name cut short.
const printed = [
    '101 execve("/usr/bin/make", ["make", "oracle-skeleton"], 0xffffc /* 30 vars */) = 0',
    '101 openat(AT_FDCWD</r>, "Makefile", O_RDONLY) = 3</r/Makefile>',
    '102 openat(AT_FDCWD</r>, "a/b.ts", O_RDONLY|O_CLOEXEC <unfinished ...>',
    '101 newfstatat(AT_FDCWD</r>, "missing.txt", 0xffff, 0) = -1 ENOENT (No such file or directory)',
    '102 <... openat resumed>) = 4</r/a/b.ts>',
    '103 openat(AT_FDCWD</r>, "out/x", O_WRONLY|O_CREAT|O_TRUNC, 0644) = 5</r/out/x>',
    '103 openat(AT_FDCWD</r>, "out/x", O_RDONLY) = 5</r/out/x>',
    '104 openat(AT_FDCWD</r>, "a", O_RDONLY|O_NONBLOCK|O_CLOEXEC|O_DIRECTORY) = 6</r/a>',
    '105 execve("/usr/bin/git", ["git", "rev-parse", "HEAD:native/door"], 0x1 /* 3 vars */) = 0',
    '105 openat(AT_FDCWD</r>, ".git/HEAD", O_RDONLY) = 3</r/.git/HEAD>',
    '107 openat(AT_FDCWD</r>, "node_modules/.pnpm/x/index.js", O_RDONLY) = 3</r/node_modules/.pnpm/x/index.js>',
    '108 openat(AT_FDCWD</tmp/elsewhere>, "y", O_RDONLY) = 3</tmp/elsewhere/y>',
    '109 mkdirat(AT_FDCWD</r>, "built", 0777) = 0',
    '109 openat(3</r/built>, "deep.txt", O_RDONLY) = 4</r/built/deep.txt>',
].join('\n');

const identity = (path: string): string => path;

// value: the real path of a probe through the workspace link of `@spwn/core` in node_modules.
const throughLink = (path: string): string => path.replace('/r/node_modules/@spwn/core', '/r/core');

describe('trace', () => {
    test('reads each path a run named, the split call joined', () => {
        // Given - the printed run
        const trace = traceOf(printed);

        // Then - each call names its path from its folder, and the split open is one read of a/b.ts
        expect(trace.accesses.map((one) => `${one.act} ${one.path} ${one.found}`)).toStrictEqual([
            'exec /usr/bin/make true',
            'read /r/Makefile true',
            'probe /r/missing.txt false',
            'read /r/a/b.ts true',
            'write /r/out/x true',
            'read /r/out/x true',
            'list /r/a true',
            'exec /usr/bin/git true',
            'read /r/.git/HEAD true',
            'read /r/node_modules/.pnpm/x/index.js true',
            'read /tmp/elsewhere/y true',
            'write /r/built true',
            'read /r/built/deep.txt true',
        ]);
        expect(trace.cut).toStrictEqual([]);
    });

    test('names a probe whose path strace cut short, which no key may hold', () => {
        // Given - a probe of a name longer than strace printed
        const trace = traceOf(
            '110 newfstatat(AT_FDCWD</r>, "lo"..., 0xffff, 0) = -1 ENOENT (No such file or directory)',
        );

        // Then - it is no access, and it is named
        expect(trace.accesses).toStrictEqual([]);
        expect(trace.cut).toStrictEqual(['110 newfstatat(AT_FDCWD</r>, "lo"...)']);
    });

    test('takes a call on a descriptor that is no file for no access at all', () => {
        // Given - a status asked of an epoll descriptor by its empty name
        const trace = traceOf(
            '112 newfstatat(5<anon_inode:[eventpoll]>, "", 0xffff, AT_EMPTY_PATH) = 0',
        );

        // Then - it is neither an access nor a name cut short
        expect([trace.accesses, trace.cut]).toStrictEqual([[], []]);
    });

    test('reads a NULL name as the descriptor itself, never as a name cut short', () => {
        // Given - a status asked of a descriptor of the tree by a NULL name
        const trace = traceOf('114 statx(4</r/a>, NULL, AT_EMPTY_PATH, STATX_ALL, 0xffff) = 0');

        // Then - it is a probe of the descriptor's own path
        expect(trace.accesses.map((one) => `${one.act} ${one.path}`)).toStrictEqual(['probe /r/a']);
        expect(trace.cut).toStrictEqual([]);
    });

    test('takes a path that resolves to no absolute one for no path of the tree', () => {
        // Given - a link of /proc that resolves to an anonymous inode
        const trace = traceOf(
            '113 readlinkat(AT_FDCWD</r>, "/proc/self/fd/5", "anon_inode:[eventpoll]", 4096) = 22',
        );

        // Then - observed from /r it is no input
        expect(observe(trace.accesses, '/r', () => 'anon_inode:[eventpoll]').inputs).toStrictEqual(
            [],
        );
    });

    test('keys a run on what it read of the tree before writing it', () => {
        // Given - the printed run
        const trace = traceOf(printed);

        // When - its accesses are observed from the root /r
        const observed = observe(trace.accesses, '/r', identity);

        // Then - its inputs are what it read of the tree and git's command, never its own output or the installed
        expect(observed.inputs.map((one) => `${one.kind} ${one.path}`).toSorted()).toStrictEqual([
            'entry Makefile',
            'entry a/b.ts',
            'entry missing.txt',
            'names a',
            'tree native/door',
        ]);
        expect([...observed.present].toSorted()).toStrictEqual(['Makefile', 'a', 'a/b.ts']);
    });

    test('keys a read of .git by a program other than git on the commit and every ref', () => {
        // Given - a program that is not git opens a ref file
        const trace = traceOf(
            '106 openat(AT_FDCWD</r>, ".git/refs/heads/main", O_RDONLY) = 3</r/.git/refs/heads/main>',
        );

        // Then - the run is keyed on the refs
        expect(observe(trace.accesses, '/r', identity).inputs).toStrictEqual([
            { kind: 'refs', path: '' },
        ]);
    });

    test('keys a path reached through a link at the path it lands on', () => {
        // Given - a probe through a workspace link of node_modules to a folder of the tree
        const trace = traceOf(
            '111 newfstatat(AT_FDCWD</r>, "node_modules/@spwn/core/x.ts", 0xffff, 0) = -1 ENOENT (No such file or directory)',
        );

        // Then - the probe is an input at the folder the link reaches
        expect(observe(trace.accesses, '/r', throughLink).inputs).toStrictEqual([
            { kind: 'entry', path: 'core/x.ts' },
        ]);
    });
});
