import { bytes, code, context, fresh, kernels, settled, text } from '../__setup__/disk.ts';

const title = 'testTheDoorHoldsFilesAsTheContractSays';
const none = { sum: '', there: false };

describe('the files contract', () => {
    afterEach(settled);
    const each = test.each(kernels());

    each(`${title}: a file is read with what was seen of it (%s)`, async (_name, open) => {
        // Given - a file laid
        const [files, disk] = await fresh(await open());
        await disk.lay('.config/git/config', '[user]\n', 0o644);

        // When - it is read
        const read = await files.read(context, '.config/git/config', 1024);

        // Then - its bytes, and what was seen of them
        expect([text(read.bytes), read.seen.there, read.seen.sum.length]).toStrictEqual([
            '[user]\n',
            true,
            64,
        ]);
    });

    each(
        `${title}: a name that leaves its folder by its letters is refused, before anything is opened (%s)`,
        async (_name, open) => {
            // Given - a file kept
            const [files, disk] = await fresh(await open());
            await disk.lay('kept', 'kept', 0o644);
            const names = ['', '/etc/passwd', '../kept', 'a/../kept', './kept', 'a//kept', 'kept/', 'a/.', 'nul\0'];

            // When - each name is read and written
            const told = [];
            for (const name of names) {
                told.push(
                    await code(async () => await files.read(context, name, 1024)),
                    await code(async () => {
                        await files.write(context, name, bytes('x'), 0o644, none);
                    }),
                );
            }

            // Then - each is outside, and the file is as it was
            expect(told).toStrictEqual(told.map(() => 'system.outside'));
            expect((await disk.holds('kept')).data).toBe('kept');
        },
    );

    each(`${title}: a file that is not there is said so (%s)`, async (_name, open) => {
        const [files] = await fresh(await open());
        expect(await code(async () => await files.read(context, 'absent', 1024))).toBe(
            'system.no-file',
        );
    });

    each(
        `${title}: a file past its bound is refused, and one at its bound is read (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('four', 'four', 0o644);
            expect(await code(async () => await files.read(context, 'four', 3))).toBe(
                'system.too-large',
            );
            expect(text((await files.read(context, 'four', 4)).bytes)).toBe('four');
        },
    );

    each(`${title}: a file named as a folder is not read through (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await disk.lay('plain', 'plain', 0o644);
        expect(await code(async () => await files.read(context, 'plain/inside', 1024))).toBe(
            'system.no-folder',
        );
    });

    each(`${title}: a folder is no file to read (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await disk.folder('kept');
        expect(await code(async () => await files.read(context, 'kept', 1024))).toBe(
            'system.not-a-file',
        );
    });

    each(
        `${title}: a write replaces a file seen whole, and keeps its mode, a strict one never widened (%s)`,
        async (_name, open) => {
            // Given - a strict file read
            const [files, disk] = await fresh(await open());
            await disk.lay('.ssh/config', 'Host old\n', 0o600);
            const read = await files.read(context, '.ssh/config', 1024);

            // When - it is written, asked a wider mode
            await files.write(context, '.ssh/config', bytes('Host new\n'), 0o644, read.seen);

            // Then - the new bytes at the old mode, and nothing beside it
            const holds = await disk.holds('.ssh/config');
            expect([holds.data, holds.mode, await disk.names('.ssh')]).toStrictEqual([
                'Host new\n',
                0o600,
                ['config'],
            ]);
        },
    );

    each(`${title}: a new file seen absent is made at its mode (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await disk.folder('.config');
        await files.write(context, '.config/spwn', bytes('on\n'), 0o640, none);
        const holds = await disk.holds('.config/spwn');
        expect([holds.data, holds.mode]).toStrictEqual(['on\n', 0o640]);
    });

    each(
        `${title}: a new file asked setuid, setgid and sticky is made at its nine bits alone (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.folder('bin');
            await files.write(context, 'bin/tool', bytes('#!/bin/sh\n'), 0o7755, none);
            const holds = await disk.holds('bin/tool');
            expect([holds.file, holds.mode]).toStrictEqual([true, 0o755]);
        },
    );

    each(
        `${title}: a write over a file changed since its read is refused, and the change kept (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('authorized_keys', 'one\n', 0o600);
            const read = await files.read(context, 'authorized_keys', 1024);
            await disk.lay('authorized_keys', 'one\ntwo\n', 0o600);
            expect(
                await code(async () => {
                    await files.write(context, 'authorized_keys', bytes('three\n'), 0o600, read.seen);
                }),
            ).toBe('system.changed');
            expect((await disk.holds('authorized_keys')).data).toBe('one\ntwo\n');
        },
    );

    each(`${title}: a file seen absent lands only where no name is (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await disk.lay('arrived', 'theirs', 0o644);
        expect(
            await code(async () => {
                await files.write(context, 'arrived', bytes('ours'), 0o644, none);
            }),
        ).toBe('system.changed');
        expect((await disk.holds('arrived')).data).toBe('theirs');
    });

    each(`${title}: a file seen that has gone is not made again (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await disk.lay('gone', 'was', 0o644);
        const read = await files.read(context, 'gone', 1024);
        await files.remove(context, 'gone', read.seen);
        expect(
            await code(async () => {
                await files.write(context, 'gone', bytes('again'), 0o644, read.seen);
            }),
        ).toBe('system.changed');
        expect((await disk.holds('gone')).file).toBe(false);
    });

    each(`${title}: a write makes no folder, and leaves none (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        expect(
            await code(async () => {
                await files.write(context, 'new/deep/file', bytes('x'), 0o644, none);
            }),
        ).toBe('system.no-folder');
        expect(await disk.names('.')).toStrictEqual([]);
    });

    each(
        `${title}: a removal takes a file seen, refuses a file changed, and never takes a folder (%s)`,
        async (_name, open) => {
            // Given - a file read, then changed
            const [files, disk] = await fresh(await open());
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

            // Then - the change and the folder were kept, and the file seen went alone
            expect(told).toStrictEqual(['system.changed', 'system.not-a-file']);
            expect([(await disk.holds('held/file')).file, (await disk.holds('held')).folder]).toStrictEqual([
                false,
                true,
            ]);
        },
    );

    each(
        `${title}: a folder is listed by the names right under it, sorted, the root as . (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('store/plugins/zsh/entry.yaml', 'x', 0o644);
            await disk.folder('store/plugins/git');
            await disk.lay('store/notes', 'x', 0o644);
            expect([
                await files.list(context, 'store/plugins'),
                await files.list(context, '.'),
            ]).toStrictEqual([['git', 'zsh'], ['store']]);
        },
    );

    each(
        `${title}: a folder not there, or a file, is no folder to list, and a name that leaves is refused (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('plain', 'x', 0o644);
            const told = [];
            for (const name of ['absent', 'plain', '../up', '/etc']) {
                told.push(await code(async () => await files.list(context, name)));
            }
            expect(told).toStrictEqual([
                'system.no-folder',
                'system.no-folder',
                'system.outside',
                'system.outside',
            ]);
        },
    );

    each(
        `${title}: a folder is made with every folder on its way, and one there is kept with what it holds (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('.spwn/kept', 'kept', 0o644);
            await files.make(context, '.spwn/histories/engine');
            const made = (await disk.holds('.spwn/histories/engine')).folder;
            await files.make(context, '.spwn/histories/engine');
            expect([made, await disk.names('.spwn')]).toStrictEqual([true, ['histories', 'kept']]);
        },
    );

    each(
        `${title}: a folder is never made over a file nor through one, and a name that leaves is refused (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('plain', 'plain', 0o644);
            const told = [];
            for (const name of ['plain', 'plain/inside', '../up', 'a/./b']) {
                told.push(
                    await code(async () => {
                        await files.make(context, name);
                    }),
                );
            }
            expect(told).toStrictEqual([
                'system.not-a-file',
                'system.not-a-file',
                'system.outside',
                'system.outside',
            ]);
            const holds = await disk.holds('plain');
            expect([holds.file, holds.data, await disk.names('.')]).toStrictEqual([
                true,
                'plain',
                ['plain'],
            ]);
        },
    );
});
