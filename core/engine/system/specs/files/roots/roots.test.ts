import { existsSync, readdirSync } from 'node:fs';

import { zip } from '../__setup__/archives.ts';
import {
    bytes,
    code,
    context,
    Disk,
    filesOf,
    kernels,
    localOf,
    settled,
    textOf,
} from '../__setup__/disk.ts';
import { asLaid, hazardous, untouched } from '../__setup__/hazardous.ts';

const title = 'testTheDoorHoldsWhatOnlyARealFolderHolds';
const none = { sum: '', there: false };

// value: how many descriptors this process holds, as its system lists them.
function descriptors(): number {
    return readdirSync(existsSync('/proc/self/fd') ? '/proc/self/fd' : '/dev/fd').length;
}

describe('roots', () => {
    afterEach(settled);

    test.each(kernels())(
        `${title}: a root that is a link holds the folder it names (%s)`,
        async (_name, open) => {
            // Given - a folder, and a link to it
            const ground = await open();
            const target = new Disk(ground, await ground.folder('real-'));
            await target.lay('config', 'mine', 0o644);
            const at = await ground.folder('at-');
            await ground.symlink(target.root, `${at}/home`);

            // When - the files of the link are read
            const files = await filesOf(ground, `${at}/home`);
            const read = await textOf(files, 'config', 1024);

            // Then - they are the files of the folder it names
            expect(read).toBe('mine');
        },
    );

    test.each(kernels())(
        `${title}: a root swapped for a link after it was opened is still the folder that was opened (%s)`,
        async (_name, open) => {
            // Given - a home opened, then moved aside, and a link to the folder outside put at its name
            const [files, home, outside] = await hazardous(open);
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

            // Then - all of it in the folder that was opened, nothing outside
            expect([read, ...told, await moved.names('.')]).toStrictEqual([
                'mine',
                'system.no-file',
                'none',
                'system.no-file',
                'none',
                ['config', 'made', 'skill'],
            ]);
            expect([...(await untouched(outside)), await outside.names('.')]).toStrictEqual([
                ...asLaid,
                ['folder', 'target'],
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a root replaced by another folder of its name is still the folder that was opened (%s)`,
        async (_name, open) => {
            // Given - a home opened, then moved aside, and another folder made at its name
            const [files, home] = await hazardous(open);
            await home.lay('config', 'mine', 0o644);
            await home.ground.rename(home.root, `${home.root}.moved`);
            await home.ground.mkdir(home.root, 0o700);
            await home.lay('config', "another's", 0o644);

            // When - the file is read
            const read = await textOf(files, 'config', 1024);

            // Then - it is the one of the folder that was opened
            expect(read).toBe('mine');
        },
    );

    test.each(kernels())(
        'a root asked again, by its name or a link to it, is the files already held, and a folder put at its name since is other files (%s)',
        async (_name, open) => {
            // Given - the system opened, a folder, and a link to it
            const ground = await open();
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

            // Then - the same files answer the same folder, and other files the folder that replaced it
            expect([...again.map((each) => each === first), replaced === first]).toStrictEqual([
                true,
                true,
                false,
            ]);
        },
    );

    test.each(kernels({ real: true }))(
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
});
