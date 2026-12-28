import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { localOf } from '../../../__tests__/files/disk.ts';
import { realKernels, settled } from '../../../__tests__/files/real.ts';

// value: the bytes of a file moved: many times the chunk a copy reads at a time, and few enough to make on a guest.
const size = 256;

// value: the most memory the program that moves it may hold, in mebibytes: below the file itself.
const ceiling = 192;

// value: the time the moving of the file is given, in milliseconds: about seven times its slowest measure, 2749 ms
// under twenty-four busy loops on tmp-bench6 (2026-12-03).
const movingTheFile = 20_000;

// value: the time the 500 asks and the two settled counts are given, in milliseconds: the asks took 509 ms at worst
// under twenty-four busy loops on tmp-bench6 (2026-12-03), and each settled count may wait up to its 5000 ms deadline.
const countingAroundTheAsks = 15_000;

async function sumOf(path: string): Promise<string> {
    const sum = new Bun.CryptoHasher('sha256');
    for await (const part of Bun.file(path).stream()) {
        sum.update(part);
    }
    return sum.digest('hex');
}

// value: how many descriptors this process holds, as its system lists them.
function descriptors(): number {
    return readdirSync(existsSync('/proc/self/fd') ? '/proc/self/fd' : '/dev/fd').length;
}

// value: the descriptors this process holds once the count has stood still for a fifth of a second: a stream closes a
// few milliseconds after its answer, longer on a loaded host, so a count taken at once holds descriptors on their way
// out. It collects nothing, so a stream left open for the collector to close is still counted.
async function steady(): Promise<number> {
    const deadline = Date.now() + 5000;
    let last = descriptors();
    let still = 0;
    while (still < 10 && Date.now() < deadline) {
        await Bun.sleep(20);
        const now = descriptors();
        still = now === last ? still + 1 : 0;
        last = now;
    }
    return last;
}

// value: the count a proof starts from: the test shares its process with the files before it, whose streams close when
// they are collected, so they are collected first, then the count is left to stand still.
async function collected(): Promise<number> {
    Bun.gc(true);
    return await steady();
}

describe('memory', () => {
    afterEach(settled);

    test.each(realKernels())(
        'real-only: the files of a root asked 500 times hold one descriptor (%s)',
        async (_name, open) => {
            // Given - the system opened, a root, and the descriptors this process holds once its files are asked
            const ground = await open();
            const local = await localOf(ground);
            const root = await ground.folder('root-');
            await local.files(root);
            const before = await collected();

            // When - they are asked 499 times more
            for (let asked = 1; asked < 500; asked += 1) {
                await local.files(root);
            }

            const after = await steady();

            // Then - no descriptor more is held once the count stands still
            expect(after).toBe(before);
        },
        countingAroundTheAsks,
    );

    test.each(realKernels())(
        'real-only: a file many times the chunk is moved whole, summed as it streams, in bounded memory (%s)',
        async (_name, open) => {
            // Given - a file of 256 MiB of random bytes in a folder of the root
            const ground = await open();
            const state = await ground.folder('state-');
            const root = await ground.folder('root-');
            await ground.mkdir(join(root, 'from'), 0o755);
            const made = Bun.spawnSync(
                [
                    'dd',
                    'if=/dev/urandom',
                    `of=${join(root, 'from', 'big')}`,
                    'bs=1048576',
                    `count=${String(size)}`,
                ],
                { cwd: root },
            );
            const before = await sumOf(join(root, 'from', 'big'));

            // When - a program of its own moves the folder, and says the most memory it held
            const moved = Bun.spawnSync(
                [
                    process.execPath,
                    join(import.meta.dir, './__fixtures__/moved.ts'),
                    state,
                    state.slice(0, state.lastIndexOf('/')),
                    root,
                ],
                { cwd: root },
            );
            const told: unknown = JSON.parse(moved.stdout.toString() || '{}');
            const peak: unknown =
                typeof told === 'object' && told !== null ? Reflect.get(told, 'peak') : 0;

            // Then - the file landed whole, the folder it left is gone, and the program held less than the file
            expect([
                made.exitCode,
                moved.exitCode,
                moved.stderr.toString(),
                await sumOf(join(root, 'to', 'big')),
                await ground.stat(join(root, 'from')),
                typeof peak === 'number' && peak > 0 && peak < ceiling * 1024,
            ]).toStrictEqual([0, 0, '', before, undefined, true]);
        },
        movingTheFile,
    );

    test.each(realKernels())(
        'real-only: a file many times the chunk is read and written in parts, new then over itself, in bounded memory (%s)',
        async (_name, open) => {
            // Given - a file of 256 MiB of random bytes in the root
            const ground = await open();
            const state = await ground.folder('state-');
            const root = await ground.folder('root-');
            const big = join(root, 'big');
            const made = Bun.spawnSync(
                ['dd', 'if=/dev/urandom', `of=${big}`, 'bs=1048576', `count=${String(size)}`],
                { cwd: root },
            );

            // When - a program of its own writes it in parts, and says the most memory it held
            const home = state.slice(0, state.lastIndexOf('/'));
            const program = join(import.meta.dir, './__fixtures__/poured.ts');
            const poured = Bun.spawnSync([process.execPath, program, state, home, root], {
                cwd: root,
            });
            const told: unknown = JSON.parse(poured.stdout.toString() || '{}');
            const peak: unknown =
                typeof told === 'object' && told !== null ? Reflect.get(told, 'peak') : 0;

            // Then - the copy is the file, and the program held less than it
            expect([
                made.exitCode,
                poured.stderr.toString(),
                await sumOf(join(root, 'copy')),
                typeof peak === 'number' && peak > 0 && peak < ceiling * 1024,
            ]).toStrictEqual([0, '', await sumOf(big), true]);
        },
        movingTheFile,
    );
});
