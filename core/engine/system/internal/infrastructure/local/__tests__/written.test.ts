import {
    chmodSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
    writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Kernel } from '../../../../contract/kernel.ts';
import { realKernel } from '../kernel.ts';
import { written } from '../written.ts';
import { ending } from './__setup__/ending.ts';

const kernel = realKernel(ending);
const built = fileURLToPath(
    new URL(
        `../../../../../../../.artifacts/door/${process.platform === 'darwin' ? 'darwin-arm64' : 'linux-arm64'}`,
        import.meta.url,
    ),
);
const bytes = readFileSync(`${built}.door`);
const enospc = 28;

let root = '';

// value: a folder of the test's own under the system's temporary one, this user's alone, which the test removes when it
// ends.
function ground(): string {
    const made = mkdtempSync(join(tmpdir(), 'door-write-'));
    root = realpathSync(made);
    chmodSync(root, 0o700);
    return root;
}

// value: a write that stops after ten bytes with the disk full.
function full(fd: number, given: Uint8Array): number {
    writeSync(fd, given.subarray(0, 10));
    return -enospc;
}

// value: the real kernel, but for its write, which the test hands: a number below zero is the system's refusal.
function writing(write: (fd: number, given: Uint8Array) => number): Kernel {
    return {
        ...kernel,
        boot: {
            ...kernel.boot,
            write: async (fd, given) => {
                const told = write(fd, given);
                return await Promise.resolve(told < 0 ? { errno: -told } : { value: told });
            },
        },
    };
}

afterEach(() => {
    chmodSync(root, 0o700);
    rmSync(root, { force: true, recursive: true });
});

describe('written', () => {
    test('a door is never written where a name is, nor through a link', async () => {
        // Given - a file, then a link to a place where nothing is, at the names a door is asked to be written at
        const state = ground();
        writeFileSync(join(state, 'kept'), 'kept');
        symlinkSync(join(state, 'elsewhere'), join(state, 'link'));
        const told = [
            await written(kernel, join(state, 'kept'), bytes),
            await written(kernel, join(state, 'link'), bytes),
        ];

        // Then - both are refused, the file is as it was, and nothing was made where the link points
        expect(told).toStrictEqual(
            ['kept', 'link'].map(
                (name) => `refused: the door could not be written at ${join(state, name)}: EEXIST`,
            ),
        );
        expect([
            readFileSync(join(state, 'kept'), 'utf8'),
            readdirSync(state).toSorted(),
        ]).toStrictEqual(['kept', ['kept', 'link']]);
    });

    test('a door written in part is taken away', async () => {
        // Given - a write that stops after ten bytes with the disk full
        const state = ground();
        const path = join(state, 'door-part');
        const told = await written(writing(full), path, bytes);

        // Then - it is refused with the system's word, and no part is left at its name
        expect(told).toBe(`refused: the door could not be written at ${path}: ENOSPC`);
        expect(readdirSync(state)).toStrictEqual([]);
    });

    test('a door written in more than one write is whole, each part at the place it follows', async () => {
        // Given - a write that stops after ten bytes the first time, then the real kernel's
        const state = ground();
        const path = join(state, 'door-short');
        const calls: number[] = [];
        const short: Kernel = {
            ...kernel,
            boot: {
                ...kernel.boot,
                write: async (fd, given, at) => {
                    calls.push(at);
                    const part = calls.length === 1 ? given.subarray(0, 10) : given;
                    return await kernel.boot.write(fd, part, at);
                },
            },
        };
        const told = await written(short, path, bytes);
        if (typeof told === 'number') {
            await kernel.boot.close(told);
        }

        // Then - the door is at its name byte for byte, its second part written after the first
        expect([typeof told, calls]).toStrictEqual(['number', [0, 10]]);
        expect(readFileSync(path).equals(bytes)).toBe(true);
    });

    test('a part written that cannot be taken away is said, never thrown', async () => {
        // Given - a write that stops after ten bytes, its folder closed to writes before it stops
        const state = ground();
        const path = join(state, 'door-part');
        const stuck = (fd: number, given: Uint8Array): number => {
            writeSync(fd, given.subarray(0, 10));
            chmodSync(state, 0o500);
            return -enospc;
        };
        const told = await written(writing(stuck), path, bytes);

        // Then - the answer says both: why the door was not written, and why its part stays
        expect(told).toBe(
            `refused: the door could not be written at ${path}: ENOSPC, and the part written could not be taken away: EACCES`,
        );
    });
});
