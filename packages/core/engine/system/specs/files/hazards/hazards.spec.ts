import { zip } from '../../../__tests__/files/archives.ts';
import { bytes, code, context } from '../../../__tests__/files/disk.ts';
import { asLaid, hazardous, link, untouched } from '../../../__tests__/files/hazardous.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { integration, marked } from '../files.specification.ts';

const title = 'testTheDoorHoldsWhatOnlyARealFolderHolds';
const none = { sum: '', there: false };

describe('hazards', () => {
    test.each(kernels(marked))(
        `${title}: a folder discarded removes a link under it as a name, and never what it points to (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder holding a link to a folder outside and a link to a file outside
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await home.lay('spwn/kept', 'ours', 0o644);
                await link(home, outside.at('folder'), 'spwn/folder');
                await link(home, outside.at('target'), 'spwn/target');

                // When - the folder is discarded
                await files.discard(context, 'spwn');
                return [await home.names('.'), ...(await untouched(outside))];
            });

            // Then - it is gone whole, and what the links named is untouched
            expect(result.value).toStrictEqual([[], ...asLaid]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a link is neither discarded as a folder nor traded (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder, and a link to a folder outside
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await home.lay('Spwn.app/version', '1', 0o644);
                await link(home, outside.at('folder'), 'linked');

                // When - the link is discarded, and traded with the folder
                const told = [
                    await code(async () => {
                        await files.discard(context, 'linked');
                    }),
                    await code(async () => {
                        await files.exchange(context, 'Spwn.app', 'linked');
                    }),
                ];
                return [
                    ...told,
                    await home.dataOf('Spwn.app/version'),
                    ...(await untouched(outside)),
                ];
            });

            // Then - both are links, and nothing changed
            expect(result.value).toStrictEqual(['system.link', 'system.link', '1', ...asLaid]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a link is unlinked only when it holds the target said, and what it points to stays (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a link to the target, and a link to a folder outside
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await home.folder('bin');
                await link(home, outside.at('target'), 'bin/ours');
                await link(home, outside.at('folder'), 'bin/theirs');

                // When - each is unlinked as a link to the target
                const elsewhere = await code(async () => {
                    await files.unlink(context, 'bin/theirs', outside.at('target'));
                });
                await files.unlink(context, 'bin/ours', outside.at('target'));
                return [elsewhere, await home.names('bin'), ...(await untouched(outside))];
            });

            // Then - the one that holds another is elsewhere and stays, the other went
            expect(result.value).toStrictEqual(['system.elsewhere', ['theirs'], ...asLaid]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a link at the file is neither read nor replaced (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a link to a file outside, at the name of a file
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await link(home, outside.at('target'), 'config');

                // When - it is read, written and removed
                const told = [
                    await code(async () => await files.read(context, 'config', 1024)),
                    await code(async () => {
                        await files.write(context, 'config', {
                            data: bytes('ours'),
                            mode: 0o644,
                            seen: none,
                        });
                    }),
                    await code(async () => {
                        await files.remove(context, 'config', none);
                    }),
                ];
                return [...told, ...(await untouched(outside))];
            });

            // Then - each is a link, and what it points to is untouched
            expect(result.value).toStrictEqual([
                'system.link',
                'system.link',
                'system.link',
                ...asLaid,
            ]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a link anywhere on the way to the file is refused, and what it names is untouched (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a link to a folder outside, on the way
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await home.folder('.config');
                await link(home, outside.at('folder'), '.config/git');

                // When - a file below it is read, written and unpacked into
                const told = [
                    await code(async () => await files.read(context, '.config/git/config', 1024)),
                    await code(async () => {
                        await files.write(context, '.config/git/new', {
                            data: bytes('ours'),
                            mode: 0o644,
                            seen: none,
                        });
                    }),
                    await code(async () => {
                        await files.unpack(
                            context,
                            zip({ body: 'x', name: 'a' }),
                            '.config/git/skill',
                            {},
                        );
                    }),
                ];
                return [...told, ...(await untouched(outside))];
            });

            // Then - each is a link, and what it names is untouched
            expect(result.value).toStrictEqual([
                'system.link',
                'system.link',
                'system.link',
                ...asLaid,
            ]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a folder that is a link, or behind one, is neither listed nor made through (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a link to a folder outside, in a folder
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await home.folder('.spwn');
                await link(home, outside.at('folder'), '.spwn/settings');

                // When - it, and a name behind it, are listed and made
                const told = [];
                for (const name of ['.spwn/settings', '.spwn/settings/deep']) {
                    told.push(
                        await code(async () => await files.list(context, name)),
                        await code(async () => {
                            await files.make(context, name);
                        }),
                    );
                }
                return [...told, ...(await untouched(outside))];
            });

            // Then - each is a link, and what it names is untouched
            expect(result.value).toStrictEqual([
                'system.link',
                'system.link',
                'system.link',
                'system.link',
                ...asLaid,
            ]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a dangling link is refused, and nothing is made through it (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a link to a name outside that is not there
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await link(home, outside.at('made'), 'config');

                // When - a file is written at it
                const told = await code(async () => {
                    await files.write(context, 'config', {
                        data: bytes('ours'),
                        mode: 0o644,
                        seen: none,
                    });
                });
                return [told, await outside.fileAt('made')];
            });

            // Then - it is a link, and nothing was made outside
            expect(result.value).toStrictEqual(['system.link', false]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a file of two names is neither read nor written, and both are left on their bytes (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file with a second name, seen as it is
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await home.lay('theirs', 'theirs', 0o644);
                await home.ground.link(home.at('theirs'), home.at('authorized_keys'));
                const seen = { sum: 'theirs', there: true };

                // When - it is read, written and removed
                const told = [
                    await code(async () => await files.read(context, 'authorized_keys', 1024)),
                    await code(async () => {
                        await files.write(context, 'authorized_keys', {
                            data: bytes('ours'),
                            mode: 0o600,
                            seen,
                        });
                    }),
                    await code(async () => {
                        await files.remove(context, 'authorized_keys', seen);
                    }),
                ];
                return [
                    ...told,
                    await home.dataOf('authorized_keys'),
                    ...(await untouched(outside)),
                ];
            });

            // Then - each has two names, and the bytes are as they were
            expect(result.value).toStrictEqual([
                'system.two-names',
                'system.two-names',
                'system.two-names',
                'theirs',
                ...asLaid,
            ]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a folder others can write is refused for a write and a removal (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file in a folder others can write
                const [files, home] = await hazardous(async () => await open(kernelName, machines));
                await home.lay('shared/file', 'one', 0o644);
                await home.ground.chmod(home.at('shared'), 0o777);
                const read = await files.read(context, 'shared/file', 1024);

                // When - it is written and removed
                const told = [
                    await code(async () => {
                        await files.write(context, 'shared/file', {
                            data: bytes('two'),
                            mode: 0o644,
                            seen: read.seen,
                        });
                    }),
                    await code(async () => {
                        await files.remove(context, 'shared/file', read.seen);
                    }),
                ];
                return told;
            });

            // Then - both are refused as an open folder
            expect(result.value).toStrictEqual(['system.open-folder', 'system.open-folder']);
        },
    );
});
