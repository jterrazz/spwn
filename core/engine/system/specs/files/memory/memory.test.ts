import { join } from 'node:path';

import { kernels, settled } from '../__setup__/disk.ts';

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

describe('memory', () => {
    afterEach(settled);

    test.each(kernels({ real: true }))(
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
