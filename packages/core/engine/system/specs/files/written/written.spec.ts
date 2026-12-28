import { kernels, open } from '../../../__tests__/files/kernels.ts';
import type { Kernel } from '../../../contract/kernel.ts';
import { written } from '../../../internal/infrastructure/local/written.ts';
import { integration, marked } from '../files.specification.ts';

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
    test.each(kernels(marked))(
        '%s: a door is never written where a name is, nor through a link',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file, then a link to a place where nothing is, at the names a door is asked to be written at
                const ground = await open(kernelName, machines);
                const bytes = await doorBytes(ground.kernel);
                const state = await ground.folder('door-write-');
                await ground.write(`${state}/kept`, 'kept');
                await ground.symlink(`${state}/elsewhere`, `${state}/link`);
                const told = [
                    await written(ground.kernel, `${state}/kept`, bytes),
                    await written(ground.kernel, `${state}/link`, bytes),
                ];
                return {
                    evidence: [
                        told,
                        [
                            new TextDecoder().decode(await ground.read(`${state}/kept`)),
                            await ground.list(state),
                        ],
                    ],
                    state,
                };
            });

            // Then - both are refused, the file is as it was, and nothing was made where the link points
            const { state } = result.value;
            expect(result.value.evidence).toStrictEqual([
                ['kept', 'link'].map(
                    (name) => `refused: the door could not be written at ${state}/${name}: EEXIST`,
                ),
                ['kept', ['kept', 'link']],
            ]);
        },
    );

    test.each(kernels(marked))('%s: a door written in part is taken away', async (kernelName) => {
        const result = await integration.call(async (machines) => {
            // Given - a write that stops after ten bytes with the disk full
            const ground = await open(kernelName, machines);
            const state = await ground.folder('door-write-');
            const path = `${state}/door-part`;
            const bytes = await doorBytes(ground.kernel);
            const told = await written(fullAfterTen(ground.kernel), path, bytes);
            return { evidence: [told, await ground.list(state)], path };
        });

        // Then - it is refused with the system's word, and no part is left at its name
        expect(result.value.evidence).toStrictEqual([
            `refused: the door could not be written at ${result.value.path}: ENOSPC`,
            [],
        ]);
    });

    test.each(kernels(marked))(
        '%s: a door written in more than one write is whole, each part at the place it follows',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a write that stops after ten bytes the first time, then the kernel's own
                const ground = await open(kernelName, machines);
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
                return [[typeof told, calls], Buffer.from(kept).equals(Buffer.from(bytes))];
            });

            // Then - the door is at its name byte for byte, its second part written after the first
            expect(result.value).toStrictEqual([['number', [0, tenBytes]], true]);
        },
    );

    test.each(kernels(marked))(
        '%s: a part written that cannot be taken away is said, never thrown',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a write that stops after ten bytes, its folder closed to writes before it stops
                const ground = await open(kernelName, machines);
                const { kernel } = ground;
                const state = await ground.folder('door-write-');
                const path = `${state}/door-part`;
                const stuck = writing(kernel, async (fd, given, at) => {
                    await kernel.boot.write(fd, given.subarray(0, tenBytes), at);
                    await ground.chmod(state, 0o500);
                    return -enospc;
                });
                const told = await written(stuck, path, await doorBytes(kernel));
                return { evidence: told, path };
            });

            // Then - the answer says both: why the door was not written, and why its part stays
            const { path } = result.value;
            expect(result.value.evidence).toBe(
                `refused: the door could not be written at ${path}: ENOSPC, and the part written could not be taken away: EACCES`,
            );
        },
    );
});
