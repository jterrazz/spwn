import { bytes, code, context, fresh } from '../../../__tests__/files/disk.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { integration, marked } from '../files.specification.ts';

function summed(data: Uint8Array): string {
    return new Bun.CryptoHasher('sha256').update(data).digest('hex');
}

const unseen = { sum: '', there: false };
const most = 4 * 1_048_576;

// value: parts that end as said: whole, or by the failure of who reads them.
async function* given(parts: readonly string[], failure?: string): AsyncGenerator<Uint8Array> {
    for (const part of parts) {
        yield await Promise.resolve(bytes(part));
    }
    if (failure !== undefined) {
        throw new Error(failure);
    }
}

// value: bytes in parts of a size, the last one shorter as may be.
async function* cut(whole: Uint8Array, size: number): AsyncGenerator<Uint8Array> {
    for (let at = 0; at < whole.length; at += size) {
        yield await Promise.resolve(whole.subarray(at, at + size));
    }
}

async function gathered(parts: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
    const read: Uint8Array[] = [];
    for await (const part of parts) {
        read.push(part);
    }
    return new Uint8Array(Buffer.concat(read));
}

// invariant: a file read or written in parts is judged as one read or written whole, and one whose parts do not all
// come is as if it was never written.
describe('parts', () => {
    test.each(kernels(marked))(
        'a file is read in parts with its size and its bits, summed alone, and written in parts whole (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file of more than one read, no part the same as another, its bits past what a copy carries
                const [files, disk] = await fresh(await open(kernelName, machines));
                const whole = Uint8Array.from({ length: 1_050_000 }, (_, at) => (at * 7) % 251);
                await disk.folder('box');
                await files.pour(context, 'box/film', {
                    mode: 0o644,
                    parts: cut(whole, 50_000),
                    seen: unseen,
                });
                await disk.ground.chmod(disk.at('box/film'), 0o777);

                // When - it is read in parts, twice, and written in parts beside it
                const read = await files.stream(context, 'box/film', most);
                const sum = await files.digest(context, 'box/film', most);
                const again = await gathered(read.parts());
                const twice = await gathered(read.parts());
                const parts = cut(again, 50_000);
                await files.pour(context, 'box/copy', { mode: read.mode, parts, seen: unseen });
                const copy = await disk.ground.read(disk.at('box/copy'));
                return [
                    [read.mode, read.size, sum === summed(whole)],
                    [Buffer.from(twice).equals(whole), Buffer.from(copy).equals(whole)],
                    await disk.modeOf('box/copy'),
                    await disk.names('box'),
                ];
            });

            // Then - what it says and what it holds are the file's, and no other file is left
            expect(result.value).toStrictEqual([
                [0o755, 1_050_000, true],
                [true, true],
                0o755,
                ['copy', 'film'],
            ]);
        },
    );

    test.each(kernels(marked))(
        'a file written while its parts are read is told as changed after its last one (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - two files, described
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('box/film', 'one two', 0o600);
                await disk.lay('box/still', 'one two', 0o600);
                const said: string[] = [];

                // When - each is read, one of them longer by then
                for (const [name, data] of [
                    ['box/film', 'one two three'],
                    ['box/still', undefined],
                ] as const) {
                    const { parts } = await files.stream(context, name, most);
                    if (data !== undefined) {
                        await disk.ground.write(disk.at(name), bytes(data));
                    }
                    said.push(
                        await code(async () => {
                            await gathered(parts());
                        }),
                    );
                }
                return said;
            });

            // Then - the one written is refused, never handed as whole
            expect(result.value[0]).toBe('system.changed');
            expect(result.value[1]).not.toBe('system.changed');
        },
    );

    test.each(kernels(marked))(
        'a sum asked in a context that ended is not made (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('box/film', 'one two', 0o600);

                // When - its sum is asked by who left
                const left = { signal: AbortSignal.abort(), values: context.values };
                return await code(async () => {
                    await files.digest(left, 'box/film', most);
                });
            });

            // Then - it is told as interrupted
            expect(result.value).toBe('system.interrupted');
        },
    );

    test.each(kernels(marked))(
        'a file says its size alone, and what a read refuses says none (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file, and a link to it
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('box/there', 'one two', 0o600);
                await disk.ground.symlink('there', disk.at('box/link'));

                // When - the size of each, of the folder and of nothing is asked, then each is read
                const said: string[][] = [];
                for (const name of ['box/there', 'box/link', 'box', 'box/none']) {
                    let size: number | undefined;
                    const sized = await code(async () => {
                        size = await files.fileSize?.(context, name);
                    });
                    const read = await code(async () => {
                        await files.read(context, name, most);
                    });
                    said.push([
                        String(size),
                        sized === read ? 'as a read' : `${sized}, not ${read}`,
                    ]);
                }
                return said;
            });

            // Then - the file says its own, and each other is refused as its read is
            const refused = ['undefined', 'as a read'];
            expect(result.value).toStrictEqual([['7', 'as a read'], refused, refused, refused]);
        },
    );

    test.each(kernels(marked))(
        'parts that do not all come leave the name as it was, and nothing beside it (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file, and a name where nothing is
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('box/there', 'the good one', 0o600);
                const sum = await files.digest(context, 'box/there', most);
                const why: string[] = [];

                // When - parts that fail midway are written at each
                for (const [name, seen] of [
                    ['box/there', { sum, there: true }],
                    ['box/new', unseen],
                ] as const) {
                    const parts = given(['half'], 'the machine went away');
                    await files
                        .pour(context, name, { mode: 0o644, parts, seen })
                        .catch((error: unknown) => {
                            why.push(String(error));
                        });
                }
                return [why, await disk.dataOf('box/there'), await disk.names('box')];
            });

            // Then - the failure is thrown as it is, the good file is whole and nothing else is there
            const said = 'Error: the machine went away';
            expect(result.value).toStrictEqual([[said, said], 'the good one', ['there']]);
        },
    );

    test.each(kernels(marked))(
        'a write in parts keeps the bits of the file it replaces, and refuses one that was not seen (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a private file, seen, then changed
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('box/there', 'one', 0o600);
                const seen = { sum: summed(bytes('one')), there: true };

                // When - it is written in parts, then again as if it was still the first one
                await files.pour(context, 'box/there', {
                    mode: 0o644,
                    parts: given(['t', 'wo']),
                    seen,
                });
                const stale = await code(async () => {
                    await files.pour(context, 'box/there', {
                        mode: 0o644,
                        parts: given(['x']),
                        seen,
                    });
                });
                const { mode } = await disk.holds('box/there');
                return [mode, stale, await disk.dataOf('box/there'), await disk.names('box')];
            });

            // Then - the first is there with the bits it had, and the second is refused
            expect(result.value).toStrictEqual([0o600, 'system.changed', 'two', ['there']]);
        },
    );
});
