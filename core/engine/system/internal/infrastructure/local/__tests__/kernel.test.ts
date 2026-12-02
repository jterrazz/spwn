import { spawnSync } from 'node:child_process';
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
import { fileURLToPath } from 'node:url';

import type { Door, Kernel } from '../../../../contract/kernel.ts';
import { realKernel } from '../kernel.ts';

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
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'k-')));
    chmodSync(root, 0o700);
    roots.push(root);
    return root;
}

// value: the door this program carries, written into `door` of a folder and loaded by the kernel's verbs alone.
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

describe('kernel', () => {
    test('every verb before the door answers a promise of a value or of the system number for why not', async () => {
        // Given - the real kernel over a folder of the test's own
        const kernel = realKernel();
        const root = ground();
        const folder = join(root, 'made');
        const answers = [
            kernel.boot.lstat(join(root, 'absent')),
            kernel.boot.mkdir(folder, 0o700),
            kernel.boot.mkdir(folder, 0o700),
            kernel.boot.openExclusive(join(root, 'absent', 'file'), 0o600),
            kernel.boot.readdir(root),
        ];

        // Then - each is a promise, and each settles to its value or its refusal, named as the system names it
        expect(answers.every((answer) => answer instanceof Promise)).toBe(true);
        const [absent, made, again, unopened, listed] = await Promise.all(answers);
        expect([
            'errno' in absent ? kernel.named(absent.errno) : 'found',
            made,
            'errno' in again ? kernel.named(again.errno) : 'made',
            'errno' in unopened ? kernel.named(unopened.errno) : 'opened',
            listed,
        ]).toStrictEqual(['ENOENT', { value: undefined }, 'EEXIST', 'ENOENT', { value: ['made'] }]);
    });

    test('a file made with no name before it is written whole, read back, and said with its mtime', async () => {
        // Given - a file made exclusively, written, then stated through its descriptor and by its path
        const kernel = realKernel();
        const root = ground();
        const path = join(root, 'file');
        const fd = await kernel.boot.openExclusive(path, 0o600);
        const opened = 'value' in fd ? fd.value : -1;
        const wrote = await kernel.boot.write(opened, new Uint8Array([1, 2, 3]), 0);
        const kept = await kernel.boot.fstat(opened);
        const found = await kernel.boot.lstat(path);
        await kernel.boot.close(opened);

        // Then - three bytes were written, and both stats say the one file, this user's, at mode 0600, of this minute
        const both = [kept, found].map((told) =>
            'value' in told && told.value !== undefined
                ? [told.value.ino, told.value.size, told.value.uid, told.value.mode % 0o1000]
                : told,
        );
        expect(wrote).toStrictEqual({ value: 3 });
        expect(both[0]).toStrictEqual(both[1]);
        expect(both[0]).toStrictEqual([lstatSync(path, { bigint: true }).ino, 3, user, 0o600]);
        const mtime = 'value' in found && found.value !== undefined ? found.value.mtime : 0;
        expect(Math.abs(mtime - Date.now())).toBeLessThan(60_000);
    });

    test('the door is loaded from a file of its own, and its verbs answer promises', async () => {
        // Given - the door loaded by the kernel, then a folder listed and a name stated through it
        const kernel = realKernel();
        const root = ground();
        const door = await loadedBy(kernel, root);
        mkdirSync(join(root, 'listed'));
        writeFileSync(join(root, 'listed', 'here'), '');
        const held = await kernel.boot.openFolder(join(root, 'listed'));
        const fd = 'value' in held ? held.value : -1;
        const listed = door.readdir(fd);
        const stat = door.fstatat(fd, 'here', door.constants.AT_SYMLINK_NOFOLLOW);
        const linked = door.openat(fd, '../listed', door.constants.O_RDONLY, 0);

        // Then - each verb is a promise, the folder holds the one name, and a name of more than one step is refused
        expect([listed, stat, linked].every((told) => told instanceof Promise)).toBe(true);
        expect(await listed).toStrictEqual({ value: ['here'] });
        expect('value' in (await stat)).toBe(true);
        expect('errno' in (await linked)).toBe(true);
        await kernel.boot.close(fd);
    });

    test('a door swapped at its name after it was written is never loaded', async () => {
        // Given - the door written, then another file put at its name before it is loaded
        const kernel = realKernel();
        const root = ground();
        const carried = await kernel.boot.carried();
        const path = join(root, 'door-swapped');
        const fd = await kernel.boot.openExclusive(path, 0o600);
        const opened = 'value' in fd ? fd.value : -1;
        await kernel.boot.write(opened, 'value' in carried ? carried.value.bytes : new Uint8Array(), 0);
        rmSync(path);
        writeFileSync(path, 'other');
        const told = await kernel.boot.load(opened, path);
        await kernel.boot.close(opened);

        // Then - the load says the file moved, and nothing was loaded
        expect(told).toStrictEqual({ moved: true });
    });

    test('a socket is listened on at a bare name in a held folder, at its mode, and the process stays where it was', async () => {
        // Given - the door loaded, a folder held by its descriptor, and the process's folder and mask read before
        const kernel = realKernel();
        const root = ground();
        await loadedBy(kernel, root);
        mkdirSync(join(root, 'held'), { mode: 0o700 });
        const held = await kernel.boot.openFolder(join(root, 'held'));
        const fd = 'value' in held ? held.value : -1;
        process.chdir(root);
        const came = process.cwd();
        const mask = process.umask();
        const listened = await kernel.listen(fd, 's.sock', 0o600);

        // Then - the socket is in the held folder alone, at 0600, and neither the folder nor the mask moved
        expect([process.cwd(), process.umask()]).toStrictEqual([came, mask]);
        expect(readdirSync(join(root, 'held'))).toStrictEqual(['s.sock']);
        expect(lstatSync(join(root, 'held', 's.sock')).mode % 0o1000).toBe(0o600);
        expect(readdirSync(came).includes('s.sock')).toBe(false);

        // Then - a dial reaches it, and its letting go takes the name away in the held folder, wherever the process is
        const dialled = await kernel.dial(join(root, 'held', 's.sock'), undefined);
        expect('value' in dialled).toBe(true);
        if ('value' in dialled) {
            dialled.value.end();
        }
        if ('value' in listened) {
            listened.value.stop();
        }
        expect([readdirSync(join(root, 'held')), process.cwd()]).toStrictEqual([[], came]);
        await kernel.boot.close(fd);
        process.chdir(import.meta.dir);
    });

    test('a dial where no socket is answers the system number for why not', async () => {
        // Given - a dial to a path where nothing is
        const kernel = realKernel();
        const root = ground();
        const told = await kernel.dial(join(root, 'absent.sock'), 1000);

        // Then - it is refused, never thrown
        expect('errno' in told).toBe(true);
    });

    test('a listen before the door is loaded is refused, and binds nothing', async () => {
        // Given - a kernel whose door is not loaded
        const kernel = realKernel();
        const root = ground();
        const held = await kernel.boot.openFolder(root);
        const fd = 'value' in held ? held.value : -1;
        const told = await kernel.listen(fd, 's.sock', 0o600);

        // Then - refused, and the folder holds nothing
        expect('errno' in told).toBe(true);
        expect(readdirSync(root)).toStrictEqual([]);
        await kernel.boot.close(fd);
    });

    test('an exit lets go of the socket and the lock it was handed, then ends the process with its code', () => {
        // Given - a process that takes a lock and listens in a folder, hands both to the kernel, and exits 7
        const root = ground();
        const entry = fileURLToPath(new URL('__fixtures__/released.ts', import.meta.url));
        const run = spawnSync(process.execPath, [entry, root], { encoding: 'utf8' });

        // Then - it said both were taken, it ended with 7, the socket's name is gone and the lock is free again
        expect([run.stdout, run.stderr, run.status]).toStrictEqual(['taken\n', '', 7]);
        expect(readdirSync(join(root, 'place')).toSorted()).toStrictEqual(['lock']);
        const again = spawnSync(process.execPath, [entry, root, 'probe'], { encoding: 'utf8' });
        expect([again.stdout, again.status]).toStrictEqual(['free\n', 0]);
    });

    test('a handle let go by its owner is forgotten, so an exit leaves what was bound at its name since', () => {
        // Given - a process that hands a listener over, lets it go itself, binds the same name again unhanded, exits
        const root = ground();
        const entry = fileURLToPath(new URL('__fixtures__/released.ts', import.meta.url));
        const run = spawnSync(process.execPath, [entry, root, 'forget'], { encoding: 'utf8' });

        // Then - the socket bound since is still at its name after the exit
        expect([run.stdout, run.stderr, run.status]).toStrictEqual(['taken\n', '', 7]);
        expect(readdirSync(join(root, 'place')).toSorted()).toStrictEqual(['lock', 's.sock']);
    });
});
