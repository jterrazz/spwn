import { tarGz, zip } from '../../../__tests__/files/archives.ts';
import type { Entry } from '../../../__tests__/files/archives.ts';
import { bytes, code, context, fresh } from '../../../__tests__/files/disk.ts';
import type { Ground } from '../../../__tests__/files/disk.ts';
import type { Machines, Name } from '../../../__tests__/files/kernels.ts';
import { held, open } from '../../../__tests__/files/kernels.ts';
import { integration, marked } from '../files.specification.ts';

const bounds = { entries: 64, most: 1_048_576, mostEach: 65_536 };
const small = { entries: 64, most: 1000, mostEach: 400 };
const plain: readonly Entry[] = [
    { name: 'skill/' },
    { body: '# skill\n', name: 'skill/SKILL.md' },
    { body: '#!/bin/sh\n', name: 'skill/bin/run', runs: true },
];
const hostiles: readonly (readonly [string, Entry])[] = [
    ['climbs', { body: 'x', name: '../../escaped' }],
    ['is absolute', { body: 'x', name: '/tmp/escaped' }],
    ['climbs from inside', { body: 'x', name: 'skill/../../escaped' }],
    ['is a link', { link: '/etc/passwd', name: 'skill/link' }],
    ['is written twice', { body: 'again', name: 'skill/SKILL.md' }],
    ['holds a backslash', { body: 'x', name: String.raw`skill\..\escaped` }],
    ['is under a file', { body: 'x', name: 'skill/SKILL.md/inside' }],
];

// value: the two forms of an archive the door unpacks.
type Form = 'tar.gz' | 'zip';

// value: an archive of a form, holding the entries given.
function archived(form: Form, ...entries: readonly Entry[]): Uint8Array {
    return form === 'zip' ? zip(...entries) : tarGz(...entries);
}

// value: what a test tells of each form of an archive in turn, each on a ground of its own, the zip's first.
async function inForms(
    kernelName: Name,
    machines: Machines,
    act: (form: Form, ground: Ground) => Promise<unknown>,
): Promise<readonly unknown[]> {
    const zipped = await act('zip', await open(kernelName, machines));
    const tarred = await act('tar.gz', await open(kernelName, machines));
    return [zipped, tarred];
}

describe('unpack', () => {
    test.each(held(marked))(
        `%s: a zip and a tar.gz of plain files land whole where nothing is (%s)`,
        async (_title, kernelName) => {
            const result = await integration.call(
                async (machines) =>
                    // Given - a folder for skills, for each form
                    await inForms(kernelName, machines, async (form, ground) => {
                        const [files, disk] = await fresh(ground);
                        await disk.folder('skills');

                        // When - the archive is unpacked where nothing is
                        await files.unpack(
                            context,
                            archived(form, ...plain),
                            'skills/review',
                            bounds,
                        );
                        const read = await disk.holds('skills/review/skill/SKILL.md');
                        const runs = await disk.holds('skills/review/skill/bin/run');
                        return [
                            read.file,
                            read.data,
                            read.mode,
                            runs.file,
                            runs.mode,
                            await disk.names('skills'),
                        ];
                    }),
            );

            // Then - each file landed at its bytes and mode, and it is the only name
            const landed = [true, '# skill\n', 0o644, true, 0o755, ['review']];
            expect(result.value).toStrictEqual([landed, landed]);
        },
    );

    test.each(held(marked))(
        `%s: a zip and a tar.gz entry asked setuid and setgid land at the bits they run with alone (%s)`,
        async (_title, kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - an archive whose entries ask setuid and setgid, for each form
                const raised: readonly Entry[] = [
                    { body: '#!/bin/sh\n', name: 'run', runs: true, setuid: true },
                    { body: 'x', name: 'notes', setuid: true },
                ];
                const told = await inForms(kernelName, machines, async (form, ground) => {
                    const [files, disk] = await fresh(ground);
                    await disk.folder('skills');

                    // When - it is unpacked
                    await files.unpack(context, archived(form, ...raised), 'skills/review', bounds);
                    return [
                        await disk.modeOf('skills/review/run'),
                        await disk.modeOf('skills/review/notes'),
                    ];
                });
                return told;
            });

            // Then - each landed at its nine bits alone
            expect(result.value).toStrictEqual([
                [0o755, 0o644],
                [0o755, 0o644],
            ]);
        },
    );

    test.each(held(marked))(
        `%s: a zip and a tar.gz never land over a name taken (%s)`,
        async (_title, kernelName) => {
            const result = await integration.call(
                async (machines) =>
                    // Given - a name taken by a file of another, for each form
                    await inForms(kernelName, machines, async (form, ground) => {
                        const [files, disk] = await fresh(ground);
                        await disk.lay('skills/review/mine', 'mine', 0o644);

                        // When - the archive is unpacked there
                        const refused = await code(async () => {
                            await files.unpack(
                                context,
                                archived(form, ...plain),
                                'skills/review',
                                bounds,
                            );
                        });
                        return [refused, await disk.names('skills/review')];
                    }),
            );

            // Then - the name is taken, and the file of another is all that is there
            const kept = ['system.taken', ['mine']];
            expect(result.value).toStrictEqual([kept, kept]);
        },
    );

    test.each(held(marked))(
        `%s: a zip and a tar.gz with an entry that climbs, is absolute, climbs from inside, is a link, is written twice, holds a backslash or is under a file are refused, and nothing of them lands (%s)`,
        async (_title, kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder for skills, for each form and each hostile entry
                const told: unknown[] = [];
                for (const [does, entry] of hostiles) {
                    told.push(
                        does,
                        await inForms(kernelName, machines, async (form, ground) => {
                            const [files, disk] = await fresh(ground);
                            await disk.folder('skills');

                            // When - an archive with a hostile entry is unpacked
                            const refused = await code(async () => {
                                await files.unpack(
                                    context,
                                    archived(form, ...plain, entry),
                                    'skills/review',
                                    bounds,
                                );
                            });
                            return [refused, await disk.names('skills'), await disk.names('.')];
                        }),
                    );
                }
                return told;
            });

            // Then - each is refused, and nothing landed or was left beside it
            const refused = ['system.hostile-archive', [], ['skills']];
            expect(result.value).toStrictEqual(
                hostiles.flatMap(([does]) => [does, [refused, refused]]),
            );
        },
    );

    test.each(held(marked))(
        `%s: a zip and a tar.gz past their bound in all are refused, though each entry is within its own (%s)`,
        async (_title, kernelName) => {
            // Given - five entries each within its own bound, and the five past the bound in all, for each form
            const many = ['a', 'b', 'c', 'd', 'e'].map((name) => ({
                body: 'x'.repeat(300),
                name,
            }));
            const result = await integration.call(
                async (machines) =>
                    await inForms(kernelName, machines, async (form, ground) => {
                        const [files, disk] = await fresh(ground);
                        await disk.folder('skills');

                        // When - they are unpacked
                        const refused = await code(async () => {
                            await files.unpack(
                                context,
                                archived(form, ...many),
                                'skills/review',
                                small,
                            );
                        });
                        return [refused, await disk.names('skills')];
                    }),
            );

            // Then - it is too large, and nothing landed
            const large = ['system.archive-too-large', []];
            expect(result.value).toStrictEqual([large, large]);
        },
    );

    test.each(held(marked))(
        `%s: a zip and a tar.gz with one entry past its own bound are refused (%s)`,
        async (_title, kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - an entry past the bound of one entry, for each form
                const told = await inForms(kernelName, machines, async (form, ground) => {
                    const [files, disk] = await fresh(ground);
                    await disk.folder('skills');

                    // When - it is unpacked
                    return await code(async () => {
                        await files.unpack(
                            context,
                            archived(form, { body: 'x'.repeat(401), name: 'big' }),
                            'skills/review',
                            small,
                        );
                    });
                });
                return told;
            });

            // Then - it is too large
            expect(result.value).toStrictEqual([
                'system.archive-too-large',
                'system.archive-too-large',
            ]);
        },
    );

    test.each(held(marked))(
        `%s: a zip and a tar.gz past their count of entries are refused (%s)`,
        async (_title, kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - more entries than the bound counts, for each form
                const told = await inForms(kernelName, machines, async (form, ground) => {
                    const [files, disk] = await fresh(ground);
                    await disk.folder('skills');

                    // When - they are unpacked
                    return await code(async () => {
                        await files.unpack(context, archived(form, ...plain), 'skills/review', {
                            ...small,
                            entries: 2,
                        });
                    });
                });
                return told;
            });

            // Then - it is too large
            expect(result.value).toStrictEqual([
                'system.archive-too-large',
                'system.archive-too-large',
            ]);
        },
    );

    test.each(held(marked))(
        `%s: a tar with an entry that is a second name of a file before it is refused, and nothing of it lands (%s)`,
        async (_title, kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a tar whose last entry is a second name of a file before it
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.folder('skills');
                const hard = tarGz(...plain, { hard: 'skill/SKILL.md', name: 'skill/again' });

                // When - it is unpacked
                const told = await code(async () => {
                    await files.unpack(context, hard, 'skills/review', bounds);
                });
                return [told, await disk.names('skills')];
            });

            // Then - it is refused, and nothing landed
            expect(result.value).toStrictEqual(['system.hostile-archive', []]);
        },
    );

    test.each(held(marked))(
        `%s: a folder lands at the bits it is asked, those it holds at their own, always its owner's (%s)`,
        async (_title, kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - an archive of folders closed to others, open to all to write, and closed to their owner
                const folders: readonly Entry[] = [
                    { bits: 0o700, name: 'shut/' },
                    { bits: 0o777, name: 'open/' },
                    { bits: 0o050, name: 'lost/' },
                    { bits: 0o600, body: 'x', name: 'shut/key' },
                ];
                const [files, disk] = await fresh(await open(kernelName, machines));
                const kept = { ...bounds, folder: 0o700, rights: true };

                // When - it is unpacked with its rights kept, and once as any archive is
                await files.unpack(context, archived('tar.gz', ...folders), 'own', kept);
                await files.unpack(context, archived('tar.gz', ...folders), 'plain', bounds);
                const at = ['', '/shut', '/open', '/lost', '/shut/key'];
                const own = await Promise.all(
                    at.map(async (one) => await disk.modeOf(`own${one}`)),
                );
                return [
                    own,
                    await files.folderMode(context, 'own'),
                    await disk.modeOf('plain/shut'),
                ];
            });

            // Then - each is as closed as it was said, 0755 at most, and an archive of any other keeps none of it
            expect(result.value).toStrictEqual([[0o700, 0o700, 0o755, 0o750, 0o600], 0o700, 0o755]);
        },
    );

    test.each(held(marked))(
        `%s: bytes that are no archive are refused (%s)`,
        async (_title, kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder for skills
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.folder('skills');

                // When - bytes that are no archive are unpacked
                const told = await code(async () => {
                    await files.unpack(
                        context,
                        bytes('not an archive at all'),
                        'skills/review',
                        bounds,
                    );
                });
                return told;
            });

            // Then - it is refused
            expect(result.value).toBe('system.hostile-archive');
        },
    );
});
