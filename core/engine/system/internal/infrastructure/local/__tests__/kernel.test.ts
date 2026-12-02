import {
    chmodSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Door, Kernel } from '../../../../contract/kernel.ts';
import { realKernel } from '../kernel.ts';
import { endedWith, ending } from './__setup__/ending.ts';

const user = process.getuid?.() ?? -1;
const roots: string[] = [];

afterAll(() => {
    for (const root of roots) {
        rmSync(root, { force: true, recursive: true });
    }
});

// value: a folder of the test's own under the system's temporary one, this user's alone; short, as a socket's path
// must be.
function ground(): string {
    const made = mkdtempSync(join(tmpdir(), 'k-'));
    const root = realpathSync(made);
    chmodSync(root, 0o700);
    roots.push(root);
    return root;
}

// value: the door this program carries, written into a folder and loaded by the kernel's verbs alone.
async function loadedBy(kernel: Kernel, root: string): Promise<Door> {
    const carried = await kernel.boot.carried();
    if ('errno' in carried) {
        throw new Error(`carried: ${kernel.named(carried.errno)}`);
    }
    const path = join(root, 'door-loaded');
    const fd = await kernel.boot.openExclusive(path, 0o600);
    if ('errno' in fd) {
        throw new Error(`open: ${kernel.named(fd.errno)}`);
    }
    await kernel.boot.write(fd.value, carried.value.bytes, 0);
    const told = await kernel.boot.load(fd.value, path);
    await kernel.boot.close(fd.value);
    await kernel.boot.rm(path);
    if (!('door' in told)) {
        throw new Error(`load: ${JSON.stringify(told)}`);
    }
    return told.door;
}

// value: the kernel's door loaded, and a folder of the test's own held by its descriptor, which `held` names.
async function heldBy(
    kernel: Kernel,
    root: string,
    held: string,
): Promise<{ readonly door: Door; readonly fd: number; readonly path: string }> {
    const door = await loadedBy(kernel, root);
    const path = join(root, held);
    mkdirSync(path, { mode: 0o700 });
    const folder = await kernel.boot.openFolder(path);
    return { door, fd: 'value' in folder ? folder.value : -1, path };
}

describe('kernel', () => {
    test('every verb before the door answers a promise of a value or of the system number for why not', async () => {
        // Given - the real kernel over a folder of the test's own
        const kernel = realKernel(ending);
        const root = ground();
        const folder = join(root, 'made');
        const absent = kernel.boot.lstat(join(root, 'absent'));
        const made = kernel.boot.mkdir(folder, 0o700);
        const again = kernel.boot.mkdir(folder, 0o700);
        const unopened = kernel.boot.openExclusive(join(root, 'absent', 'file'), 0o600);
        const listed = kernel.boot.readdir(root);

        // Then - each is a promise, and each settles to its value or its refusal, named as the system names it
        expect(
            [absent, made, again, unopened, listed].every((told) => told instanceof Promise),
        ).toBe(true);
        const [lost, done, twice, closed, names] = await Promise.all([
            absent,
            made,
            again,
            unopened,
            listed,
        ]);
        expect([
            'errno' in lost ? kernel.named(lost.errno) : 'found',
            done,
            'errno' in twice ? kernel.named(twice.errno) : 'made',
            'errno' in closed ? kernel.named(closed.errno) : 'opened',
            names,
        ]).toStrictEqual(['ENOENT', { value: undefined }, 'EEXIST', 'ENOENT', { value: ['made'] }]);
    });

    test('a file made with no name before it is written whole, read back, and said with its mtime', async () => {
        // Given - a file made exclusively, written, then stated through its descriptor and by its path
        const kernel = realKernel(ending);
        const root = ground();
        const path = join(root, 'file');
        const fd = await kernel.boot.openExclusive(path, 0o600);
        const opened = 'value' in fd ? fd.value : -1;
        const wrote = await kernel.boot.write(opened, new Uint8Array([1, 2, 3]), 0);
        const kept = await kernel.boot.fstat(opened);
        const found = await kernel.boot.lstat(path);
        await kernel.boot.close(opened);

        // Then - three bytes were written, and both stats say the one file, this user's, at mode 0600, as the system does
        const both = [kept, found].map((told) =>
            'value' in told
                ? [told.value.ino, told.value.size, told.value.uid, told.value.mode % 0o1000]
                : told,
        );
        const stat = lstatSync(path, { bigint: true });
        expect(wrote).toStrictEqual({ value: 3 });
        expect(both[0]).toStrictEqual(both[1]);
        expect(both[0]).toStrictEqual([stat.ino, 3, user, 0o600]);
        expect('value' in found ? found.value.mtime : undefined).toBe(Number(stat.mtimeMs));
    });

    test('the door is loaded from a file of its own, and its verbs answer promises', async () => {
        // Given - the door loaded by the kernel, then a folder listed and a name stated through it
        const kernel = realKernel(ending);
        const root = ground();
        const { door, fd } = await heldBy(kernel, root, 'listed');
        writeFileSync(join(root, 'listed', 'here'), '');
        const listed = door.readdir(fd);
        const stat = door.fstatat(fd, 'here', door.constants.AT_SYMLINK_NOFOLLOW);
        const linked = door.openat(fd, '../listed', door.constants.O_RDONLY, 0);

        // Then - each verb is a promise, the folder holds the one name, and a name of more than one step is refused
        expect([listed, stat, linked].every((told) => told instanceof Promise)).toBe(true);
        const [names, found, refused] = await Promise.all([listed, stat, linked]);
        expect([names, 'value' in found, 'errno' in refused]).toStrictEqual([
            { value: ['here'] },
            true,
            true,
        ]);
        await kernel.boot.close(fd);
    });

    test('a door swapped at its name after it was written is never loaded', async () => {
        // Given - the door written, then another file put at its name before it is loaded
        const kernel = realKernel(ending);
        const root = ground();
        const carried = await kernel.boot.carried();
        const path = join(root, 'door-swapped');
        const fd = await kernel.boot.openExclusive(path, 0o600);
        const opened = 'value' in fd ? fd.value : -1;
        await kernel.boot.write(
            opened,
            'value' in carried ? carried.value.bytes : new Uint8Array(),
            0,
        );
        rmSync(path);
        writeFileSync(path, 'other');
        const told = await kernel.boot.load(opened, path);
        await kernel.boot.close(opened);

        // Then - the load says the file moved, and nothing was loaded
        expect(told).toStrictEqual({ moved: true });
    });

    test('a socket is listened on at a bare name in a held folder, at its mode, and the process stays where it was', async () => {
        // Given - the door loaded, a folder held by its descriptor, and the process's folder and mask read before
        const kernel = realKernel(ending);
        const root = ground();
        const { fd, path } = await heldBy(kernel, root, 'held');
        process.chdir(root);
        const came = process.cwd();
        const mask = process.umask(0o777);
        process.umask(mask);
        const listened = await kernel.listen(fd, 's.sock', 0o600);
        const after = process.umask(mask);

        // Then - the socket is in the held folder alone, at 0600, and neither the folder nor the mask moved
        expect([process.cwd(), after]).toStrictEqual([came, mask]);
        expect(readdirSync(path)).toStrictEqual(['s.sock']);
        expect(lstatSync(join(path, 's.sock')).mode % 0o1000).toBe(0o600);
        expect(readdirSync('.')).toStrictEqual(['held']);
        if ('value' in listened) {
            listened.value.stop();
        }
        await kernel.boot.close(fd);
        process.chdir(import.meta.dir);
    });

    test('a socket is dialled, and its letting go takes the name away in the held folder, wherever the process is', async () => {
        // Given - a socket listened on in a held folder, and the process standing in another
        const kernel = realKernel(ending);
        const root = ground();
        const { fd, path } = await heldBy(kernel, root, 'held');
        const listened = await kernel.listen(fd, 's.sock', 0o600);
        process.chdir(root);
        const came = process.cwd();
        const dialled = await kernel.dial(join(path, 's.sock'));
        if ('value' in dialled) {
            dialled.value.end();
        }
        if ('value' in listened) {
            listened.value.stop();
        }

        // Then - a dial reached it, and the name is gone from the held folder, the process still where it was
        expect('value' in dialled).toBe(true);
        expect([readdirSync(path), process.cwd()]).toStrictEqual([[], came]);
        await kernel.boot.close(fd);
        process.chdir(import.meta.dir);
    });

    test('a dial where no socket is answers the system number for why not', async () => {
        // Given - a dial to a path where nothing is
        const kernel = realKernel(ending);
        const root = ground();
        const told = await kernel.dial(join(root, 'absent.sock'));

        // Then - it is refused, never thrown
        expect('errno' in told).toBe(true);
    });

    test('a listen before the door is loaded is refused, and binds nothing', async () => {
        // Given - a kernel whose door is not loaded
        const kernel = realKernel(ending);
        const root = ground();
        const held = await kernel.boot.openFolder(root);
        const fd = 'value' in held ? held.value : -1;
        const told = await kernel.listen(fd, 's.sock', 0o600);

        // Then - refused, and the folder holds nothing
        expect('errno' in told).toBe(true);
        expect(readdirSync(root)).toStrictEqual([]);
        await kernel.boot.close(fd);
    });

    test('an exit lets go of the socket and the lock it was handed, then ends the process with its code', async () => {
        // Given - a lock taken and a socket listened on in a held folder, both handed to the kernel
        const kernel = realKernel(ending);
        const { door, fd, path } = await heldBy(kernel, ground(), 'place');
        const { constants: numbers } = door;
        const lock = await door.openat(
            fd,
            'lock',
            numbers.O_RDWR + numbers.O_CREAT + numbers.O_NOFOLLOW,
            0o600,
        );
        const lockFd = 'value' in lock ? lock.value : -1;
        await door.flock(lockFd, numbers.LOCK_EX + numbers.LOCK_NB);
        const listened = await kernel.listen(fd, 's.sock', 0o600);
        if ('value' in listened) {
            kernel.self.releaseAtExit({ listener: listened.value });
        }
        kernel.self.releaseAtExit({ fd: lockFd });

        // When - the process exits with 7
        let code: number | undefined;
        try {
            kernel.self.exit(7);
        } catch (error) {
            code = endedWith(error);
        }

        // Then - it ends with 7, the socket's name is gone, and the lock is free again
        const again = await door.openat(fd, 'lock', numbers.O_RDWR + numbers.O_NOFOLLOW, 0);
        const free = await door.flock(
            'value' in again ? again.value : -1,
            numbers.LOCK_EX + numbers.LOCK_NB,
        );
        expect([code, readdirSync(path)]).toStrictEqual([7, ['lock']]);
        expect(free).toStrictEqual({ value: undefined });
    });

    test('an exit lets go of the socket while the lock is still held, and of the lock last', async () => {
        // Given - a lock taken and handed to the kernel, then a listener whose letting go asks whether the lock is free
        const kernel = realKernel(ending);
        const { door, fd } = await heldBy(kernel, ground(), 'place');
        const { constants: numbers } = door;
        const flags = numbers.O_RDWR + numbers.O_CREAT + numbers.O_NOFOLLOW;
        const lock = await door.openat(fd, 'lock', flags, 0o600);
        const lockFd = 'value' in lock ? lock.value : -1;
        await door.flock(lockFd, numbers.LOCK_EX + numbers.LOCK_NB);
        const other = await door.openat(fd, 'lock', flags, 0o600);
        const listened = await kernel.listen(fd, 's.sock', 0o600);
        const asked: Promise<unknown>[] = [];
        kernel.self.releaseAtExit({ fd: lockFd });
        kernel.self.releaseAtExit({
            listener: {
                accept: async () =>
                    'value' in listened ? await listened.value.accept() : undefined,
                stop: () => {
                    asked.push(
                        door.flock(
                            'value' in other ? other.value : -1,
                            numbers.LOCK_EX + numbers.LOCK_NB,
                        ),
                    );
                    if ('value' in listened) {
                        listened.value.stop();
                    }
                },
            },
        });

        // When - the process exits
        try {
            kernel.self.exit(0);
        } catch {
            asked.push(Promise.resolve('ended'));
        }

        // Then - when the socket was let go, the lock was still held by the process
        const answers = await Promise.all(asked);
        expect(answers).toStrictEqual([{ errno: numbers.EWOULDBLOCK }, 'ended']);
        await kernel.boot.close('value' in other ? other.value : -1);
        await kernel.boot.close(fd);
    });

    test('a listener its owner let go is forgotten, so an exit never lets it go again', async () => {
        // Given - a socket handed to the kernel and let go by its owner, then the process in a folder it cannot list
        const kernel = realKernel(ending);
        const root = ground();
        const { fd } = await heldBy(kernel, root, 'held');
        const listened = await kernel.listen(fd, 's.sock', 0o600);
        if ('value' in listened) {
            kernel.self.releaseAtExit({ listener: listened.value });
            listened.value.stop();
        }
        const blind = join(root, 'blind');
        mkdirSync(blind, { mode: 0o300 });
        process.chdir(blind);

        // When - the process exits
        let code: number | undefined;
        try {
            kernel.self.exit(0);
        } catch (error) {
            code = endedWith(error);
        }

        // Then - it ended, and stands where it stood: a folder it cannot list, never `/`
        let listed: unknown;
        try {
            listed = readdirSync('.');
        } catch (error) {
            listed = error instanceof Error && 'code' in error ? error.code : error;
        }
        process.chdir(import.meta.dir);
        chmodSync(blind, 0o700);
        await kernel.boot.close(fd);
        expect([code, listed]).toStrictEqual([0, 'EACCES']);
    });

    test('every verb added for the system brick answers a promise, run at once, and the process is where it was while they interleave', async () => {
        // Given - the door loaded, a file and a folder held, and the mask and folder of the process read before
        const kernel = realKernel(ending);
        const root = ground();
        const { door, fd, path } = await heldBy(kernel, root, 'held');
        writeFileSync(join(path, 'file'), 'file');
        process.chdir(root);
        const came = process.cwd();
        const mask = process.umask(0o022);
        process.umask(mask);
        const file = await door.openat(fd, 'file', door.constants.O_RDWR + door.constants.O_NOFOLLOW, 0);
        const opened = 'value' in file ? file.value : -1;

        // When - every verb is called at once, a program started in another folder among them
        const told = [
            kernel.boot.fsync(fd),
            kernel.boot.fchmod(opened, 0o600),
            kernel.boot.read(opened, 2),
            kernel.boot.stat(join(path, 'file')),
            kernel.boot.realpath(join(path, 'file')),
            kernel.boot.openFile(join(path, 'file')),
            kernel.isatty(opened),
            kernel.account(),
            kernel.kill(process.pid, 0),
            door.dup(opened),
            door.getpgid(0),
            door.linkat(fd, 'file', 'again'),
            door.symlinkat(fd, 'link', 'file'),
            kernel.spawn({
                args: ['-P'],
                environment: {},
                folder: path,
                program: '/bin/pwd',
                session: true,
                streams: 'piped',
            }),
        ];
        const umaskDuring = process.umask(mask);
        const cwdDuring = process.cwd();

        // Then - each is a promise, each answers a value, and neither the folder nor the mask moved at any time
        expect(told.every((each) => each instanceof Promise)).toBe(true);
        const answers = await Promise.all(told);
        expect(answers.filter((each) => 'errno' in each)).toStrictEqual([]);
        expect([cwdDuring, umaskDuring, process.cwd(), process.umask(mask)]).toStrictEqual([
            came,
            mask,
            came,
            mask,
        ]);
        expect(readdirSync(path).toSorted()).toStrictEqual(['again', 'file', 'link']);
        await kernel.boot.close(opened);
        await kernel.boot.close(fd);
        process.chdir(import.meta.dir);
    });

    test('the account is the one the system lists for this user, and the program is the one running', async () => {
        // Given - the name and the home the system's list of users holds, as a shell reads them with no HOME
        const kernel = realKernel(ending);
        const listed = Bun.spawnSync(['/bin/sh', '-c', 'name=$(/usr/bin/id -un); eval "echo $name ~$name"'], {
            env: {},
        })
            .stdout.toString()
            .trim();
        const told = await kernel.account();

        // Then - the name and the home are the system's, and the program is this process's own
        expect('value' in told ? `${told.value.name} ${told.value.home}` : told).toBe(listed);
        expect(kernel.self.executable).toBe(process.execPath);
    });

    test('a program at the terminal of this process shares its streams and its group, and its exit is the answer', async () => {
        // Given - a program started on this process's own streams, outside a session of its own
        const kernel = realKernel(ending);
        const started = await kernel.spawn({
            args: ['-c', 'exit 4'],
            environment: {},
            program: '/bin/sh',
            session: false,
            streams: 'attended',
        });

        // Then - it exits with 4, and has no stream of its own to read
        const child = 'value' in started ? started.value : undefined;
        expect(await child?.exited).toStrictEqual({ code: 4 });
        expect(await child?.output()).toBeUndefined();
    });

    test('a descriptor closed by its owner through the kernel is forgotten, so an exit never closes its number again', async () => {
        // Given - a descriptor handed over then closed by its owner, and its number given to another file
        const kernel = realKernel(ending);
        const root = ground();
        const first = await kernel.boot.openExclusive(join(root, 'first'), 0o600);
        const number = 'value' in first ? first.value : -1;
        kernel.self.releaseAtExit({ fd: number });
        await kernel.boot.close(number);
        const second = await kernel.boot.openExclusive(join(root, 'second'), 0o600);

        // When - the process exits
        let code: number | undefined;
        try {
            kernel.self.exit(7);
        } catch (error) {
            code = endedWith(error);
        }

        // Then - the number is the other file's, and it is still open
        const written = await kernel.boot.write(number, new Uint8Array([1]), 0);
        expect([code, second, written]).toStrictEqual([7, { value: number }, { value: 1 }]);
        await kernel.boot.close(number);
    });
});
