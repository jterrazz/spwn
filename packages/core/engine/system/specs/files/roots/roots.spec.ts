import { zip } from '../../../__tests__/files/archives.ts';
import {
    bytes,
    code,
    context,
    Disk,
    filesOf,
    localOf,
    textOf,
} from '../../../__tests__/files/disk.ts';
import { asLaid, hazardous, untouched } from '../../../__tests__/files/hazardous.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { integration, marked } from '../files.specification.ts';

const title = 'testTheDoorHoldsWhatOnlyARealFolderHolds';
const none = { sum: '', there: false };

describe('roots', () => {
    test.each(kernels(marked))(
        `${title}: a root that is a link holds the folder it names (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder, and a link to it
                const ground = await open(kernelName, machines);
                const target = new Disk(ground, await ground.folder('real-'));
                await target.lay('config', 'mine', 0o644);
                const at = await ground.folder('at-');
                await ground.symlink(target.root, `${at}/home`);

                // When - the files of the link are read
                const files = await filesOf(ground, `${at}/home`);
                const read = await textOf(files, 'config', 1024);
                return read;
            });

            // Then - they are the files of the folder it names
            expect(result.value).toBe('mine');
        },
    );

    test.each(kernels(marked))(
        `${title}: a root swapped for a link after it was opened is still the folder that was opened (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a home opened, then moved aside, and a link to the folder outside put at its name
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await home.lay('config', 'mine', 0o644);
                const moved = new Disk(home.ground, `${home.root}.moved`);
                await home.ground.rename(home.root, moved.root);
                await home.ground.symlink(outside.root, home.root);

                // When - it is read, written, removed from and unpacked into
                const read = await textOf(files, 'config', 1024);
                const told = [
                    await code(async () => await files.read(context, 'target', 1024)),
                    await code(async () => {
                        await files.write(context, 'made', {
                            data: bytes('ours'),
                            mode: 0o644,
                            seen: none,
                        });
                    }),
                    await code(async () => {
                        await files.remove(context, 'target', none);
                    }),
                    await code(async () => {
                        await files.unpack(context, zip({ body: 'x', name: 'a' }), 'skill', {
                            entries: 4,
                            most: 1024,
                            mostEach: 1024,
                        });
                    }),
                ];
                return [
                    [read, ...told, await moved.names('.')],
                    [...(await untouched(outside)), await outside.names('.')],
                ];
            });

            // Then - all of it in the folder that was opened, nothing outside
            expect(result.value).toStrictEqual([
                [
                    'mine',
                    'system.no-file',
                    'none',
                    'system.no-file',
                    'none',
                    ['config', 'made', 'skill'],
                ],
                [...asLaid, ['folder', 'target']],
            ]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a root replaced by another folder of its name is still the folder that was opened (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a home opened, then moved aside, and another folder made at its name
                const [files, home] = await hazardous(async () => await open(kernelName, machines));
                await home.lay('config', 'mine', 0o644);
                await home.ground.rename(home.root, `${home.root}.moved`);
                await home.ground.mkdir(home.root, 0o700);
                await home.lay('config', "another's", 0o644);

                // When - the file is read
                const read = await textOf(files, 'config', 1024);
                return read;
            });

            // Then - it is the one of the folder that was opened
            expect(result.value).toBe('mine');
        },
    );

    test.each(kernels(marked))(
        'a root asked again, by its name or a link to it, is the files already held, and a folder put at its name since is other files (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - the system opened, a folder, and a link to it
                const ground = await open(kernelName, machines);
                const local = await localOf(ground);
                const root = await ground.folder('root-');
                const at = await ground.folder('at-');
                await ground.symlink(root, `${at}/home`);

                // When - its files are asked by its name and by the link, then of a folder put at its name
                const first = await local.files(root);
                const again = [await local.files(root), await local.files(`${at}/home`)];
                await ground.rename(root, `${root}.moved`);
                await ground.mkdir(root, 0o700);
                const replaced = await local.files(root);
                return [...again.map((each) => each === first), replaced === first];
            });

            // Then - the same files answer the same folder, and other files the folder that replaced it
            expect(result.value).toStrictEqual([true, true, false]);
        },
    );
});
