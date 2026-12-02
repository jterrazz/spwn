import { tarGz, zip } from '../__setup__/archives.ts';
import type { Entry } from '../__setup__/archives.ts';
import { bytes, code, context, fresh, kernels, settled } from '../__setup__/disk.ts';

const title = 'testTheDoorHoldsFilesAsTheContractSays';
const bounds = { entries: 64, most: 1 << 20, mostEach: 1 << 16 };
const small = { entries: 64, most: 1000, mostEach: 400 };
const plain: readonly Entry[] = [
    { name: 'skill/' },
    { body: '# skill\n', name: 'skill/SKILL.md' },
    { body: '#!/bin/sh\n', name: 'skill/bin/run', runs: true },
];
const forms = [
    ['zip', zip],
    ['tar.gz', tarGz],
] as const;
const hostiles: readonly (readonly [string, Entry])[] = [
    ['climbs', { body: 'x', name: '../../escaped' }],
    ['is absolute', { body: 'x', name: '/tmp/escaped' }],
    ['climbs from inside', { body: 'x', name: 'skill/../../escaped' }],
    ['is a link', { link: '/etc/passwd', name: 'skill/link' }],
    ['is written twice', { body: 'again', name: 'skill/SKILL.md' }],
    ['holds a backslash', { body: 'x', name: 'skill\\..\\escaped' }],
    ['is under a file', { body: 'x', name: 'skill/SKILL.md/inside' }],
];

describe('an archive lands whole or not at all, in either form', () => {
    afterEach(settled);
    const each = test.each(kernels());

    for (const [form, write] of forms) {
        each(`${title}: a ${form} of plain files lands whole where nothing is (%s)`, async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.folder('skills');
            await files.unpack(context, write(...plain), 'skills/review', bounds);
            const read = await disk.holds('skills/review/skill/SKILL.md');
            const runs = await disk.holds('skills/review/skill/bin/run');
            expect([read.file, read.data, read.mode, runs.file, runs.mode, await disk.names('skills')]).toStrictEqual([
                true,
                '# skill\n',
                0o644,
                true,
                0o755,
                ['review'],
            ]);
        });

        each(
            `${title}: a ${form} entry asked setuid and setgid lands at the bits it runs with alone (%s)`,
            async (_name, open) => {
                const [files, disk] = await fresh(await open());
                await disk.folder('skills');
                const raised: readonly Entry[] = [
                    { body: '#!/bin/sh\n', name: 'run', runs: true, setuid: true },
                    { body: 'x', name: 'notes', setuid: true },
                ];
                await files.unpack(context, write(...raised), 'skills/review', bounds);
                expect([
                    (await disk.holds('skills/review/run')).mode,
                    (await disk.holds('skills/review/notes')).mode,
                ]).toStrictEqual([0o755, 0o644]);
            },
        );

        each(`${title}: a ${form} never lands over a name taken (%s)`, async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('skills/review/mine', 'mine', 0o644);
            expect(
                await code(async () => {
                    await files.unpack(context, write(...plain), 'skills/review', bounds);
                }),
            ).toBe('system.taken');
            expect(await disk.names('skills/review')).toStrictEqual(['mine']);
        });

        for (const [does, entry] of hostiles) {
            each(
                `${title}: a ${form} with an entry that ${does} is refused, and nothing of it lands (%s)`,
                async (_name, open) => {
                    const [files, disk] = await fresh(await open());
                    await disk.folder('skills');
                    expect(
                        await code(async () => {
                            await files.unpack(context, write(...plain, entry), 'skills/review', bounds);
                        }),
                    ).toBe('system.hostile-archive');
                    expect([await disk.names('skills'), await disk.names('.')]).toStrictEqual([[], ['skills']]);
                },
            );
        }

        each(
            `${title}: a ${form} past its bound in all is refused, though each entry is within its own (%s)`,
            async (_name, open) => {
                const [files, disk] = await fresh(await open());
                await disk.folder('skills');
                const many = ['a', 'b', 'c', 'd', 'e'].map((name) => ({ body: 'x'.repeat(300), name }));
                expect(
                    await code(async () => {
                        await files.unpack(context, write(...many), 'skills/review', small);
                    }),
                ).toBe('system.archive-too-large');
                expect(await disk.names('skills')).toStrictEqual([]);
            },
        );

        each(`${title}: a ${form} with one entry past its own bound is refused (%s)`, async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.folder('skills');
            expect(
                await code(async () => {
                    await files.unpack(context, write({ body: 'x'.repeat(401), name: 'big' }), 'skills/review', small);
                }),
            ).toBe('system.archive-too-large');
        });

        each(`${title}: a ${form} past its count of entries is refused (%s)`, async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.folder('skills');
            expect(
                await code(async () => {
                    await files.unpack(context, write(...plain), 'skills/review', { ...small, entries: 2 });
                }),
            ).toBe('system.archive-too-large');
        });
    }

    each(
        `${title}: a tar with an entry that is a second name of a file before it is refused, and nothing of it lands (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.folder('skills');
            const hard = tarGz(...plain, { hard: 'skill/SKILL.md', name: 'skill/again' });
            expect(
                await code(async () => {
                    await files.unpack(context, hard, 'skills/review', bounds);
                }),
            ).toBe('system.hostile-archive');
            expect(await disk.names('skills')).toStrictEqual([]);
        },
    );

    each(`${title}: bytes that are no archive are refused (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await disk.folder('skills');
        expect(
            await code(async () => {
                await files.unpack(context, bytes('not an archive at all'), 'skills/review', bounds);
            }),
        ).toBe('system.hostile-archive');
    });
});
