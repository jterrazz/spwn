import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { localOf } from '../__setup__/disk.ts';
import { realKernels, settled } from '../__setup__/real.ts';

// value: the bytes of a file moved: many times the chunk a copy reads at a time, and few enough to make on a guest.
const size = 256;

// value: the most memory the program that moves it may hold, in mebibytes: below the file itself.
const ceiling = 192;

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
            const before = descriptors();

            // When - they are asked 499 times more
            for (let asked = 1; asked < 500; asked += 1) {
                await local.files(root);
            }

            // Then - no descriptor more is held
            expect(descriptors()).toBe(before);
        },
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
    );
});
