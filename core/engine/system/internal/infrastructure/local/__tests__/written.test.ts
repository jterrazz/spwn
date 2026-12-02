import type { Kernel } from '../../../../contract/kernel.ts';
import { written } from '../written.ts';
import { kernels, settled } from './__setup__/kernels.ts';

const enospc = 28;
const tenBytes = 10;

async function doorBytes(kernel: Kernel): Promise<Uint8Array> {
    const carried = await kernel.boot.carried();
    if ('errno' in carried) {
        throw new Error('the door this program carries cannot be read');
    }
    return carried.value.bytes;
}

// value: the kernel it is given, but for its write, which the test hands: a number below zero is the system's refusal.
function writing(
    kernel: Kernel,
    write: (fd: number, given: Uint8Array, at: number) => Promise<number>,
): Kernel {
    return {
        ...kernel,
        boot: {
            ...kernel.boot,
            write: async (fd, given, at) => {
                const told = await write(fd, given, at);
                return told < 0 ? { errno: -told } : { value: told };
            },
        },
    };
}

// value: a write that stops after ten bytes with the disk full.
function fullAfterTen(kernel: Kernel): Kernel {
    return writing(kernel, async (fd, given, at) => {
        await kernel.boot.write(fd, given.subarray(0, tenBytes), at);
        return -enospc;
    });
}

describe('written', () => {
    afterEach(settled);

    test.each(kernels())(
        '%s: a door is never written where a name is, nor through a link',
        async (_name, open) => {
            // Given - a file, then a link to a place where nothing is, at the names a door is asked to be written at
            const ground = await open();
            const bytes = await doorBytes(ground.kernel);
            const state = await ground.folder('door-write-');
            await ground.write(`${state}/kept`, 'kept');
            await ground.symlink(`${state}/elsewhere`, `${state}/link`);
            const told = [
                await written(ground.kernel, `${state}/kept`, bytes),
                await written(ground.kernel, `${state}/link`, bytes),
            ];

            // Then - both are refused, the file is as it was, and nothing was made where the link points
            expect(told).toStrictEqual(
                ['kept', 'link'].map(
                    (name) => `refused: the door could not be written at ${state}/${name}: EEXIST`,
                ),
            );
            expect([
                new TextDecoder().decode(await ground.read(`${state}/kept`)),
                await ground.list(state),
            ]).toStrictEqual(['kept', ['kept', 'link']]);
        },
    );

    test.each(kernels())('%s: a door written in part is taken away', async (_name, open) => {
        // Given - a write that stops after ten bytes with the disk full
        const ground = await open();
        const state = await ground.folder('door-write-');
        const path = `${state}/door-part`;
        const bytes = await doorBytes(ground.kernel);
        const told = await written(fullAfterTen(ground.kernel), path, bytes);
        const left = await ground.list(state);

        // Then - it is refused with the system's word, and no part is left at its name
        expect(told).toBe(`refused: the door could not be written at ${path}: ENOSPC`);
        expect(left).toStrictEqual([]);
    });

    test.each(kernels())(
        '%s: a door written in more than one write is whole, each part at the place it follows',
        async (_name, open) => {
            // Given - a write that stops after ten bytes the first time, then the kernel's own
            const ground = await open();
            const { kernel } = ground;
            const bytes = await doorBytes(kernel);
            const state = await ground.folder('door-write-');
            const path = `${state}/door-short`;
            const calls: number[] = [];
            const short = writing(kernel, async (fd, given, at) => {
                calls.push(at);
                const part = calls.length === 1 ? given.subarray(0, tenBytes) : given;
                const told = await kernel.boot.write(fd, part, at);
                return 'value' in told ? told.value : -told.errno;
            });
            const told = await written(short, path, bytes);
            if (typeof told === 'number') {
                await kernel.boot.close(told);
            }
            const kept = await ground.read(path);

            // Then - the door is at its name byte for byte, its second part written after the first
            expect([typeof told, calls]).toStrictEqual(['number', [0, tenBytes]]);
            expect(Buffer.from(kept).equals(Buffer.from(bytes))).toBe(true);
        },
    );

    test.each(kernels())(
        '%s: a part written that cannot be taken away is said, never thrown',
        async (_name, open) => {
            // Given - a write that stops after ten bytes, its folder closed to writes before it stops
            const ground = await open();
            const { kernel } = ground;
            const state = await ground.folder('door-write-');
            const path = `${state}/door-part`;
            const stuck = writing(kernel, async (fd, given, at) => {
                await kernel.boot.write(fd, given.subarray(0, tenBytes), at);
                await ground.chmod(state, 0o500);
                return -enospc;
            });
            const told = await written(stuck, path, await doorBytes(kernel));

            // Then - the answer says both: why the door was not written, and why its part stays
            expect(told).toBe(
                `refused: the door could not be written at ${path}: ENOSPC, and the part written could not be taken away: EACCES`,
            );
        },
    );
});
