import { tarGz, zip } from '../__setup__/archives.ts';
import type { Entry } from '../__setup__/archives.ts';
import { bytes, code, context, fresh } from '../__setup__/disk.ts';
import { kernels, settled } from '../__setup__/kernels.ts';
import type { Ground } from '../__setup__/disk.ts';

const title = 'testTheDoorHoldsFilesAsTheContractSays';
const bounds = { entries: 64, most: 1_048_576, mostEach: 65_536 };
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
    ['holds a backslash', { body: 'x', name: String.raw`skill\..\escaped` }],
    ['is under a file', { body: 'x', name: 'skill/SKILL.md/inside' }],
];

function formed(): readonly (readonly [
    string,
    string,
    (typeof forms)[number][1],
    () => Promise<Ground>,
])[] {
    return forms.flatMap(([form, write]) =>
        kernels().map(([name, open]) => [form, name, write, open] as const),
    );
}

describe('unpack', () => {
    afterEach(settled);

    test.each(formed())(
        `${title}: a %s of plain files lands whole where nothing is (%s)`,
        async (_form, _name, write, open) => {
            // Given - a folder for skills
            const [files, disk] = await fresh(await open());
            await disk.folder('skills');

            // When - the archive is unpacked where nothing is
            await files.unpack(context, write(...plain), 'skills/review', bounds);

            // Then - each file landed at its bytes and mode, and it is the only name
            const read = await disk.holds('skills/review/skill/SKILL.md');
            const runs = await disk.holds('skills/review/skill/bin/run');
            expect([
                read.file,
                read.data,
                read.mode,
                runs.file,
                runs.mode,
                await disk.names('skills'),
            ]).toStrictEqual([true, '# skill\n', 0o644, true, 0o755, ['review']]);
        },
    );

    test.each(formed())(
        `${title}: a %s entry asked setuid and setgid lands at the bits it runs with alone (%s)`,
        async (_form, _name, write, open) => {
            // Given - an archive whose entries ask setuid and setgid
            const [files, disk] = await fresh(await open());
            await disk.folder('skills');
            const raised: readonly Entry[] = [
                { body: '#!/bin/sh\n', name: 'run', runs: true, setuid: true },
                { body: 'x', name: 'notes', setuid: true },
            ];

            // When - it is unpacked
            await files.unpack(context, write(...raised), 'skills/review', bounds);

            // Then - each landed at its nine bits alone
            expect([
                await disk.modeOf('skills/review/run'),
                await disk.modeOf('skills/review/notes'),
            ]).toStrictEqual([0o755, 0o644]);
        },
    );

    test.each(formed())(
        `${title}: a %s never lands over a name taken (%s)`,
        async (_form, _name, write, open) => {
            // Given - a name taken by a file of another
            const [files, disk] = await fresh(await open());
            await disk.lay('skills/review/mine', 'mine', 0o644);

            // When - the archive is unpacked there
            const told = await code(async () => {
                await files.unpack(context, write(...plain), 'skills/review', bounds);
            });

            // Then - the name is taken, and the file of another is all that is there
            expect([told, await disk.names('skills/review')]).toStrictEqual([
                'system.taken',
                ['mine'],
            ]);
        },
    );

    test.each(
        hostiles.flatMap(([does, entry]) =>
            formed().map(
                ([form, name, write, open]) =>
                    [
                        `${form} with an entry that ${does} is refused, and nothing of it lands (${name})`,
                        write,
                        entry,
                        open,
                    ] as const,
            ),
        ),
    )(`${title}: a %s`, async (_label, write, entry, open) => {
        // Given - a folder for skills
        const [files, disk] = await fresh(await open());
        await disk.folder('skills');

        // When - an archive with a hostile entry is unpacked
        const told = await code(async () => {
            await files.unpack(context, write(...plain, entry), 'skills/review', bounds);
        });

        // Then - it is refused, and nothing landed or was left beside it
        expect([told, await disk.names('skills'), await disk.names('.')]).toStrictEqual([
            'system.hostile-archive',
            [],
            ['skills'],
        ]);
    });

    test.each(formed())(
        `${title}: a %s past its bound in all is refused, though each entry is within its own (%s)`,
        async (_form, _name, write, open) => {
            // Given - five entries each within its own bound, and the five past the bound in all
            const [files, disk] = await fresh(await open());
            await disk.folder('skills');
            const many = ['a', 'b', 'c', 'd', 'e'].map((name) => ({
                body: 'x'.repeat(300),
                name,
            }));

            // When - they are unpacked
            const told = await code(async () => {
                await files.unpack(context, write(...many), 'skills/review', small);
            });

            // Then - it is too large, and nothing landed
            expect([told, await disk.names('skills')]).toStrictEqual([
                'system.archive-too-large',
                [],
            ]);
        },
    );

    test.each(formed())(
        `${title}: a %s with one entry past its own bound is refused (%s)`,
        async (_form, _name, write, open) => {
            // Given - an entry past the bound of one entry
            const [files, disk] = await fresh(await open());
            await disk.folder('skills');

            // When - it is unpacked
            const told = await code(async () => {
                await files.unpack(
                    context,
                    write({ body: 'x'.repeat(401), name: 'big' }),
                    'skills/review',
                    small,
                );
            });

            // Then - it is too large
            expect(told).toBe('system.archive-too-large');
        },
    );

    test.each(formed())(
        `${title}: a %s past its count of entries is refused (%s)`,
        async (_form, _name, write, open) => {
            // Given - more entries than the bound counts
            const [files, disk] = await fresh(await open());
            await disk.folder('skills');

            // When - they are unpacked
            const told = await code(async () => {
                await files.unpack(context, write(...plain), 'skills/review', {
                    ...small,
                    entries: 2,
                });
            });

            // Then - it is too large
            expect(told).toBe('system.archive-too-large');
        },
    );

    test.each(kernels())(
        `${title}: a tar with an entry that is a second name of a file before it is refused, and nothing of it lands (%s)`,
        async (_name, open) => {
            // Given - a tar whose last entry is a second name of a file before it
            const [files, disk] = await fresh(await open());
            await disk.folder('skills');
            const hard = tarGz(...plain, { hard: 'skill/SKILL.md', name: 'skill/again' });

            // When - it is unpacked
            const told = await code(async () => {
                await files.unpack(context, hard, 'skills/review', bounds);
            });

            // Then - it is refused, and nothing landed
            expect([told, await disk.names('skills')]).toStrictEqual([
                'system.hostile-archive',
                [],
            ]);
        },
    );

    test.each(kernels())(
        `${title}: bytes that are no archive are refused (%s)`,
        async (_name, open) => {
            // Given - a folder for skills
            const [files, disk] = await fresh(await open());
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

            // Then - it is refused
            expect(told).toBe('system.hostile-archive');
        },
    );
});
