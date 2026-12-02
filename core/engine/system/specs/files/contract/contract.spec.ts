import { bytes, code, context, fresh, text, textOf } from '../__setup__/disk.ts';
import { kernels, open } from '../__setup__/kernels.ts';
import { integration, marked } from '../files.specification.ts';

const title = 'testTheDoorHoldsFilesAsTheContractSays';
const none = { sum: '', there: false };

describe('contract', () => {
    test.each(kernels(marked))(
        `${title}: a file is read with what was seen of it (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file laid
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('.config/git/config', '[user]\n', 0o644);

                // When - it is read
                const read = await files.read(context, '.config/git/config', 1024);
                return [text(read.bytes), read.seen.there, read.seen.sum.length];
            });

            // Then - its bytes, and what was seen of them
            expect(result.value).toStrictEqual(['[user]\n', true, 64]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a name that leaves its folder by its letters is refused, before anything is opened (%s)`,
        async (kernelName) => {
            // Given - a file kept, and names that leave their folder
            const names = [
                '',
                '/etc/passwd',
                '../kept',
                'a/../kept',
                './kept',
                'a//kept',
                'kept/',
                'a/.',
                'nul\0',
            ];
            const result = await integration.call(async (machines) => {
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('kept', 'kept', 0o644);

                // When - each name is read and written
                const told = [];
                for (const name of names) {
                    told.push(
                        await code(async () => await files.read(context, name, 1024)),
                        await code(async () => {
                            await files.write(context, name, {
                                data: bytes('x'),
                                mode: 0o644,
                                seen: none,
                            });
                        }),
                    );
                }
                return [...told, await disk.dataOf('kept')];
            });

            // Then - each is outside, and the file is as it was
            expect(result.value).toStrictEqual([
                ...names.flatMap(() => ['system.outside', 'system.outside']),
                'kept',
            ]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a file that is not there is said so (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a root with nothing in it
                const [files] = await fresh(await open(kernelName, machines));

                // When - a file is read
                const told = await code(async () => await files.read(context, 'absent', 1024));
                return told;
            });

            // Then - no file is there
            expect(result.value).toBe('system.no-file');
        },
    );

    test.each(kernels(marked))(
        `${title}: a file past its bound is refused, and one at its bound is read (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file of four bytes
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('four', 'four', 0o644);

                // When - it is read under its size, then at it
                const past = await code(async () => await files.read(context, 'four', 3));
                const at = await textOf(files, 'four', 4);
                return [past, at];
            });

            // Then - the first is too large, the second reads whole
            expect(result.value).toStrictEqual(['system.too-large', 'four']);
        },
    );

    test.each(kernels(marked))(
        `${title}: a file named as a folder is not read through (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a plain file
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('plain', 'plain', 0o644);

                // When - a name below it is read
                const told = await code(
                    async () => await files.read(context, 'plain/inside', 1024),
                );
                return told;
            });

            // Then - no folder is on its way
            expect(result.value).toBe('system.no-folder');
        },
    );

    test.each(kernels(marked))(`${title}: a folder is no file to read (%s)`, async (kernelName) => {
        const result = await integration.call(async (machines) => {
            // Given - a folder
            const [files, disk] = await fresh(await open(kernelName, machines));
            await disk.folder('kept');

            // When - it is read
            const told = await code(async () => await files.read(context, 'kept', 1024));
            return told;
        });

        // Then - it is no file
        expect(result.value).toBe('system.not-a-file');
    });

    test.each(kernels(marked))(
        `${title}: a write replaces a file seen whole, and keeps its mode, a strict one never widened (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a strict file read
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('.ssh/config', 'Host old\n', 0o600);
                const read = await files.read(context, '.ssh/config', 1024);

                // When - it is written, asked a wider mode
                await files.write(context, '.ssh/config', {
                    data: bytes('Host new\n'),
                    mode: 0o644,
                    seen: read.seen,
                });

                // Then - the new bytes at the old mode, and nothing beside it
                const holds = await disk.holds('.ssh/config');
                return [holds.data, holds.mode, await disk.names('.ssh')];
            });
            expect(result.value).toStrictEqual(['Host new\n', 0o600, ['config']]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a new file seen absent is made at its mode (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder with no file in it
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.folder('.config');

                // When - a file seen absent is written
                await files.write(context, '.config/spwn', {
                    data: bytes('on\n'),
                    mode: 0o640,
                    seen: none,
                });

                // Then - it holds the bytes at the mode asked
                const holds = await disk.holds('.config/spwn');
                return [holds.data, holds.mode];
            });
            expect(result.value).toStrictEqual(['on\n', 0o640]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a new file asked setuid, setgid and sticky is made at its nine bits alone (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.folder('bin');

                // When - a file is written with the three bits raised
                await files.write(context, 'bin/tool', {
                    data: bytes('#!/bin/sh\n'),
                    mode: 0o7755,
                    seen: none,
                });

                // Then - it is a file at its nine bits
                const holds = await disk.holds('bin/tool');
                return [holds.file, holds.mode];
            });
            expect(result.value).toStrictEqual([true, 0o755]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a write over a file changed since its read is refused, and the change kept (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file read, then changed by another
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('authorized_keys', 'one\n', 0o600);
                const read = await files.read(context, 'authorized_keys', 1024);
                await disk.lay('authorized_keys', 'one\ntwo\n', 0o600);

                // When - it is written from what was read
                const told = await code(async () => {
                    await files.write(context, 'authorized_keys', {
                        data: bytes('three\n'),
                        mode: 0o600,
                        seen: read.seen,
                    });
                });
                return [told, await disk.dataOf('authorized_keys')];
            });

            // Then - it is refused and the change is kept
            expect(result.value).toStrictEqual(['system.changed', 'one\ntwo\n']);
        },
    );

    test.each(kernels(marked))(
        `${title}: a file seen absent lands only where no name is (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file that arrived after it was seen absent
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('arrived', 'theirs', 0o644);

                // When - it is written as if absent
                const told = await code(async () => {
                    await files.write(context, 'arrived', {
                        data: bytes('ours'),
                        mode: 0o644,
                        seen: none,
                    });
                });
                return [told, await disk.dataOf('arrived')];
            });

            // Then - it is refused and theirs is kept
            expect(result.value).toStrictEqual(['system.changed', 'theirs']);
        },
    );

    test.each(kernels(marked))(
        `${title}: a file seen that has gone is not made again (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file read, then removed
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('gone', 'was', 0o644);
                const read = await files.read(context, 'gone', 1024);
                await files.remove(context, 'gone', read.seen);

                // When - it is written from what was read
                const told = await code(async () => {
                    await files.write(context, 'gone', {
                        data: bytes('again'),
                        mode: 0o644,
                        seen: read.seen,
                    });
                });
                return [told, await disk.fileAt('gone')];
            });

            // Then - it is refused and nothing is made
            expect(result.value).toStrictEqual(['system.changed', false]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a write makes no folder, and leaves none (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a root with nothing in it
                const [files, disk] = await fresh(await open(kernelName, machines));

                // When - a file is written below folders that are not there
                const told = await code(async () => {
                    await files.write(context, 'new/deep/file', {
                        data: bytes('x'),
                        mode: 0o644,
                        seen: none,
                    });
                });
                return [told, await disk.names('.')];
            });

            // Then - there is no folder, and none was made
            expect(result.value).toStrictEqual(['system.no-folder', []]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a removal takes a file seen, refuses a file changed, and never takes a folder (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file read, then changed
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('held/file', 'one', 0o644);
                const read = await files.read(context, 'held/file', 1024);
                await disk.lay('held/file', 'two', 0o644);

                // When - the changed file and its folder are removed, then the file read again is
                const told = [
                    await code(async () => {
                        await files.remove(context, 'held/file', read.seen);
                    }),
                    await code(async () => {
                        await files.remove(context, 'held', none);
                    }),
                ];
                const again = await files.read(context, 'held/file', 1024);
                await files.remove(context, 'held/file', again.seen);
                return [told, [await disk.fileAt('held/file'), await disk.folderAt('held')]];
            });

            // Then - the change and the folder were kept, and the file seen went alone
            expect(result.value).toStrictEqual([
                ['system.changed', 'system.not-a-file'],
                [false, true],
            ]);
        },
    );
});
