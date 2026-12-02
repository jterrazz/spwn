import { held } from '../../../../../kernel/failure/failure.ts';
import { readOnly } from '../../../composition.ts';
import { bytes, context, fresh, text } from '../__setup__/disk.ts';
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

    test.each(kernels())(
        'testTheFilesOfAMachineOnlyReadRefuseEveryWrite: they are read and listed as the files under them, and every write is refused naming the machine (%s)',
        async (_name, open) => {
            // Given - the files of a machine laid, and only read
            const [under, disk] = await fresh(await open());
            await disk.lay('.gitconfig', '[user]\n', 0o644);
            const files = readOnly(under, 'dev');

            // When - it is read, then written, removed, unpacked into, made, discarded and erased in
            const read = await files.read(context, '.gitconfig', 1024);
            const refused = [];
            for (const act of [
                async () => {
                    await files.write(context, '.gitconfig', {
                        data: bytes('x'),
                        mode: 0o644,
                        seen: read.seen,
                    });
                },
                async () => {
                    await files.remove(context, '.gitconfig', read.seen);
                },
                async () => {
                    await files.unpack(context, new Uint8Array(), 'skills', {});
                },
                async () => {
                    await files.make(context, 'skills');
                },
                async () => {
                    await files.discard(context, 'skills');
                },
                async () => {
                    await files.erase(context, 'skills');
                },
            ]) {
                refused.push(
                    await act().then(
                        () => 'none',
                        (error: unknown) =>
                            `${held(error)?.mode.code ?? 'none'} of ${held(error)?.subject ?? 'none'}`,
                    ),
                );
            }

            // Then - the read, every write refused as read only naming the machine, and nothing changed under it
            expect([
                text(read.bytes),
                refused,
                await disk.dataOf('.gitconfig'),
                await files.list(context, '.'),
            ]).toStrictEqual([
                '[user]\n',
                Array.from({ length: 6 }, () => 'system.read-only of dev'),
                '[user]\n',
                ['.gitconfig'],
            ]);
        },
    );
});
