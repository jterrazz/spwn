import { context, fresh } from '../__setup__/disk.ts';
import { kernels, settled } from '../__setup__/kernels.ts';

describe('private', () => {
    afterEach(settled);

    test.each(kernels())(
        'testTheDoorMakesAPrivateFolderForTheOwnerAlone: a private folder is made at mode 0700 with each folder on its way that was not there, one there keeps its mode, and Make still makes 0755 (%s)',
        async (_name, open) => {
            // Given - a folder there already, at 0755
            const [files, disk] = await fresh(await open());
            await disk.ground.mkdir(disk.at('kept'), 0o755);
            await disk.ground.chmod(disk.at('kept'), 0o755);

            // When - private folders are made under it and anew, a plain one, and the one there made private
            await files.private(context, 'kept/own');
            await files.private(context, 'a/b/own');
            await files.make(context, 'plain');
            await files.private(context, 'kept');

            // Then - each new private folder at 0700, the way folders too, the plain one at 0755, the one kept as it was
            const modes = [];
            for (const name of ['kept/own', 'a/b/own', 'plain', 'kept', 'a']) {
                modes.push(await disk.modeOf(name));
            }
            expect(modes).toStrictEqual([0o700, 0o700, 0o755, 0o755, 0o700]);
        },
    );
});
