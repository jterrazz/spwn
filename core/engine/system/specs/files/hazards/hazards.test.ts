import { zip } from '../__setup__/archives.ts';
import { bytes, code, context } from '../__setup__/disk.ts';
import { kernels, settled } from '../__setup__/kernels.ts';
import { asLaid, hazardous, link, untouched } from '../__setup__/hazardous.ts';

const title = 'testTheDoorHoldsWhatOnlyARealFolderHolds';
const none = { sum: '', there: false };

describe('hazards', () => {
    afterEach(settled);

    test.each(kernels())(
        `${title}: a folder discarded removes a link under it as a name, and never what it points to (%s)`,
        async (_name, open) => {
            // Given - a folder holding a link to a folder outside and a link to a file outside
            const [files, home, outside] = await hazardous(open);
            await home.lay('spwn/kept', 'ours', 0o644);
            await link(home, outside.at('folder'), 'spwn/folder');
            await link(home, outside.at('target'), 'spwn/target');

            // When - the folder is discarded
            await files.discard(context, 'spwn');

            // Then - it is gone whole, and what the links named is untouched
            expect([await home.names('.'), ...(await untouched(outside))]).toStrictEqual([
                [],
                ...asLaid,
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a link is neither discarded as a folder nor traded (%s)`,
        async (_name, open) => {
            // Given - a folder, and a link to a folder outside
            const [files, home, outside] = await hazardous(open);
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

            // Then - both are links, and nothing changed
            expect([
                ...told,
                await home.dataOf('Spwn.app/version'),
                ...(await untouched(outside)),
            ]).toStrictEqual(['system.link', 'system.link', '1', ...asLaid]);
        },
    );

    test.each(kernels())(
        `${title}: a link is unlinked only when it holds the target said, and what it points to stays (%s)`,
        async (_name, open) => {
            // Given - a link to the target, and a link to a folder outside
            const [files, home, outside] = await hazardous(open);
            await home.folder('bin');
            await link(home, outside.at('target'), 'bin/ours');
            await link(home, outside.at('folder'), 'bin/theirs');

            // When - each is unlinked as a link to the target
            const elsewhere = await code(async () => {
                await files.unlink(context, 'bin/theirs', outside.at('target'));
            });
            await files.unlink(context, 'bin/ours', outside.at('target'));

            // Then - the one that holds another is elsewhere and stays, the other went
            expect([
                elsewhere,
                await home.names('bin'),
                ...(await untouched(outside)),
            ]).toStrictEqual(['system.elsewhere', ['theirs'], ...asLaid]);
        },
    );

    test.each(kernels())(
        `${title}: a link at the file is neither read nor replaced (%s)`,
        async (_name, open) => {
            // Given - a link to a file outside, at the name of a file
            const [files, home, outside] = await hazardous(open);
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

            // Then - each is a link, and what it points to is untouched
            expect([...told, ...(await untouched(outside))]).toStrictEqual([
                'system.link',
                'system.link',
                'system.link',
                ...asLaid,
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a link anywhere on the way to the file is refused, and what it names is untouched (%s)`,
        async (_name, open) => {
            // Given - a link to a folder outside, on the way
            const [files, home, outside] = await hazardous(open);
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

            // Then - each is a link, and what it names is untouched
            expect([...told, ...(await untouched(outside))]).toStrictEqual([
                'system.link',
                'system.link',
                'system.link',
                ...asLaid,
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a folder that is a link, or behind one, is neither listed nor made through (%s)`,
        async (_name, open) => {
            // Given - a link to a folder outside, in a folder
            const [files, home, outside] = await hazardous(open);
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

            // Then - each is a link, and what it names is untouched
            expect([...told, ...(await untouched(outside))]).toStrictEqual([
                ...told.map(() => 'system.link'),
                ...asLaid,
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a dangling link is refused, and nothing is made through it (%s)`,
        async (_name, open) => {
            // Given - a link to a name outside that is not there
            const [files, home, outside] = await hazardous(open);
            await link(home, outside.at('made'), 'config');

            // When - a file is written at it
            const told = await code(async () => {
                await files.write(context, 'config', {
                    data: bytes('ours'),
                    mode: 0o644,
                    seen: none,
                });
            });

            // Then - it is a link, and nothing was made outside
            expect([told, await outside.fileAt('made')]).toStrictEqual(['system.link', false]);
        },
    );

    test.each(kernels())(
        `${title}: a file of two names is neither read nor written, and both are left on their bytes (%s)`,
        async (_name, open) => {
            // Given - a file with a second name, seen as it is
            const [files, home, outside] = await hazardous(open);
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

            // Then - each has two names, and the bytes are as they were
            expect([
                ...told,
                await home.dataOf('authorized_keys'),
                ...(await untouched(outside)),
            ]).toStrictEqual([
                'system.two-names',
                'system.two-names',
                'system.two-names',
                'theirs',
                ...asLaid,
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a folder others can write is refused for a write and a removal (%s)`,
        async (_name, open) => {
            // Given - a file in a folder others can write
            const [files, home] = await hazardous(open);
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

            // Then - both are refused as an open folder
            expect(told).toStrictEqual(['system.open-folder', 'system.open-folder']);
        },
    );

    test.each(kernels())(
        `${title}: a link at a folder is neither listed nor discarded, and what it names is untouched (%s)`,
        async (_name, open) => {
            // Given - a link to a folder outside, in a folder
            const [files, home, outside] = await hazardous(open);
            await home.folder('agents');
            await link(home, outside.at('folder'), 'agents/neo');

            // When - it is listed and discarded
            const told = [
                await code(async () => await files.list(context, 'agents/neo')),
                await code(async () => {
                    await files.discard(context, 'agents/neo');
                }),
            ];

            // Then - both are links, the link is kept, and what it names is untouched
            expect([
                ...told,
                await files.list(context, 'agents'),
                ...(await untouched(outside)),
            ]).toStrictEqual(['system.link', 'system.link', ['neo'], ...asLaid]);
        },
    );

    test.each(kernels())(
        `${title}: a link on the way to a folder is refused for a list and a discard (%s)`,
        async (_name, open) => {
            // Given - a link to the folder outside, on the way
            const [files, home, outside] = await hazardous(open);
            await link(home, outside.root, 'agents');

            // When - a folder below it is listed and discarded
            const told = [
                await code(async () => await files.list(context, 'agents/folder')),
                await code(async () => {
                    await files.discard(context, 'agents/folder');
                }),
            ];

            // Then - both are links, and what it names is untouched
            expect([...told, ...(await untouched(outside))]).toStrictEqual([
                'system.link',
                'system.link',
                ...asLaid,
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a link under a discarded folder is taken itself, and what it names is untouched (%s)`,
        async (_name, open) => {
            // Given - a folder holding links to a folder and a file outside
            const [files, home, outside] = await hazardous(open);
            await home.lay('agents/neo/agent.yaml', 'x', 0o644);
            await link(home, outside.at('folder'), 'agents/neo/playbooks');
            await link(home, outside.at('target'), 'agents/neo/SOUL.md');

            // When - the folder is discarded
            await files.discard(context, 'agents/neo');

            // Then - it is gone whole, and what the links named is untouched
            expect([await home.names('agents'), ...(await untouched(outside))]).toStrictEqual([
                [],
                ...asLaid,
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a folder in a folder others can write is not discarded (%s)`,
        async (_name, open) => {
            // Given - a folder in a folder others can write
            const [files, home] = await hazardous(open);
            await home.lay('shared/neo/agent.yaml', 'x', 0o644);
            await home.ground.chmod(home.at('shared'), 0o777);

            // When - it is discarded
            const told = await code(async () => {
                await files.discard(context, 'shared/neo');
            });

            // Then - it is refused as an open folder, and kept
            expect([told, await home.dataOf('shared/neo/agent.yaml')]).toStrictEqual([
                'system.open-folder',
                'x',
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a write and a removal leave no lock and no file of their own behind (%s)`,
        async (_name, open) => {
            // Given - a file read
            const [files, home] = await hazardous(open);
            await home.lay('.zshrc', 'export A=1\n', 0o644);
            const read = await files.read(context, '.zshrc', 1024);

            // When - it is written, then written again from the same read
            await files.write(context, '.zshrc', {
                data: bytes('export A=2\n'),
                mode: 0o644,
                seen: read.seen,
            });
            const stale = await code(async () => {
                await files.write(context, '.zshrc', {
                    data: bytes('stale'),
                    mode: 0o644,
                    seen: read.seen,
                });
            });

            // Then - the second is changed, and the folder holds the file alone
            expect([stale, await home.names('.')]).toStrictEqual(['system.changed', ['.zshrc']]);
        },
    );
});
