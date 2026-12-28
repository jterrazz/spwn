import { context, fresh } from '../../../__tests__/files/disk.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { integration, marked } from '../files.specification.ts';

describe('private', () => {
    test.each(kernels(marked))(
        'testTheDoorMakesAPrivateFolderForTheOwnerAlone: a private folder is made at mode 0700 with each folder on its way that was not there, one there keeps its mode, and Make still makes 0755 (%s)',
        async (kernelName) => {
            // Given - a folder there already, at 0755
            const result = await integration.call(async (machines) => {
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.ground.mkdir(disk.at('kept'), 0o755);
                await disk.ground.chmod(disk.at('kept'), 0o755);

                // When - private folders are made under it and anew, a plain one, and the one there made private
                await files.private(context, 'kept/own');
                await files.private(context, 'a/b/own');
                await files.make(context, 'plain');
                await files.private(context, 'kept');
                const modes = [];
                for (const each of ['kept/own', 'a/b/own', 'plain', 'kept', 'a']) {
                    modes.push(await disk.modeOf(each));
                }
                return modes;
            });

            // Then - each new private folder at 0700, the way folders too, the plain one at 0755, the one kept as it was
            expect(result.value).toStrictEqual([0o700, 0o700, 0o755, 0o755, 0o700]);
        },
    );
});
