import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Files } from '../../../contract/files.ts';
import { code, context, Disk, fresh, kernels, settled } from '../__setup__/disk.ts';
import type { Ground } from '../__setup__/disk.ts';

const contract = 'testTheDoorHoldsFilesAsTheContractSays';
const hazards = 'testTheDoorErasesAndMovesAFolderAsOnlyARealFolderHoldsIt';

async function lay(disk: Disk): Promise<void> {
    await disk.lay('.npm/_cacache/index', 'index', 0o644);
    await disk.lay('.npm/_cacache/content/a1', 'content', 0o600);
    await disk.folder('.npm/_logs');
    await disk.lay('.npmrc', 'cache=~/.npm\n', 0o644);
}

async function whole(disk: Disk): Promise<readonly unknown[]> {
    return [
        (await disk.holds('.npm/_cacache/index')).data,
        (await disk.holds('.npm/_cacache/content/a1')).data,
        (await disk.holds('.npm/_logs')).folder,
    ];
}

const wholeAsLaid = ['index', 'content', true];

// value: a context that is done after a count of asks, so a move is interrupted between two of its files.
function midway(left: { count: number }): Context {
    const { signal } = new AbortController();
    Object.defineProperty(signal, 'aborted', {
        get: () => {
            if (left.count <= 0) {
                return true;
            }
            left.count -= 1;
            return false;
        },
    });
    return { signal, values: background().values };
}

describe('an erase and a move, as the contract says', () => {
    afterEach(settled);
    const each = test.each(kernels());

    each(`${contract}: an erase takes a folder with everything under it, and nothing beside it (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await lay(disk);
        await files.erase(context, '.npm');
        expect([
            await disk.names('.'),
            (await disk.holds('.npm/_logs')).folder,
            (await disk.holds('.npmrc')).data,
        ]).toStrictEqual([['.npmrc'], false, 'cache=~/.npm\n']);
    });

    each(
        `${contract}: an erase of a folder not there, or of a file, is said so, and a name that leaves is refused (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await lay(disk);
            const told = [];
            for (const name of ['.cache', '.npmrc', '', '.', '/', '..', '../.npm', '.npm/..']) {
                told.push(
                    await code(async () => {
                        await files.erase(context, name);
                    }),
                );
            }
            expect(told).toStrictEqual([
                'system.no-folder',
                'system.no-folder',
                ...told.slice(2).map(() => 'system.outside'),
            ]);
            expect(await whole(disk)).toStrictEqual(wholeAsLaid);
        },
    );

    each(
        `${contract}: a name is under a folder that holds it, made or not yet, and under no folder that is not there or beside it (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await lay(disk);
            await disk.folder('.cache');
            const told = [];
            for (const name of ['.npm', '.npm/_cacache/index', '.npm/not/yet', '.cache/npm', '.npmrc']) {
                told.push(await files.under(context, name, ['.npm', '.absent']));
            }
            expect(told).toStrictEqual([true, true, true, false, false]);
            expect(await code(async () => await files.under(context, '.npm', ['../.npm']))).toBe('system.outside');
            expect(await whole(disk)).toStrictEqual(wholeAsLaid);
        },
    );

    each(
        `${contract}: a folder has one device and number, read again the same, which no other folder has, and a file has none (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await lay(disk);
            await disk.folder('.cache');
            const first = await files.identity(context, '.npm/_logs');
            const again = await files.identity(context, '.npm/_logs');
            const other = await files.identity(context, '.cache');
            expect([again, other === first || (other.dev === first.dev && other.ino === first.ino)]).toStrictEqual([
                first,
                false,
            ]);
            const told = [];
            for (const name of ['.npmrc', '.absent', '../.npm']) {
                told.push(await code(async () => await files.identity(context, name)));
            }
            expect(told).toStrictEqual(['system.no-folder', 'system.no-folder', 'system.outside']);
        },
    );

    each(`${contract}: a move lands every file at its bytes and its mode, and takes the source (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await lay(disk);
        await disk.folder('.cache');
        await files.move(context, '.npm', '.cache/npm');
        const moved = await disk.holds('.cache/npm/_cacache/content/a1');
        expect([
            moved.data,
            moved.mode,
            (await disk.holds('.cache/npm/_cacache/index')).data,
            (await disk.holds('.cache/npm/_logs')).folder,
            await disk.names('.'),
        ]).toStrictEqual(['content', 0o600, 'index', true, ['.cache', '.npmrc']]);
    });

    each(`${contract}: a move never lands over a name taken, and leaves both as they were (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await lay(disk);
        await disk.lay('.cache/npm/_cacache/index', 'theirs', 0o644);
        expect(
            await code(async () => {
                await files.move(context, '.npm', '.cache/npm');
            }),
        ).toBe('system.taken');
        expect([...(await whole(disk)), (await disk.holds('.cache/npm/_cacache/index')).data]).toStrictEqual([
            ...wholeAsLaid,
            'theirs',
        ]);
    });

    each(
        `${contract}: a move whose destination has no folder, or whose source is none, is refused and changes nothing (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await lay(disk);
            const told = [
                await code(async () => {
                    await files.move(context, '.npm', '.cache/npm');
                }),
                await code(async () => {
                    await files.move(context, '.bun', '.cache/bun');
                }),
            ];
            expect([...told, ...(await whole(disk))]).toStrictEqual([
                'system.no-folder',
                'system.no-folder',
                ...wholeAsLaid,
            ]);
        },
    );

    each(
        `${contract}: a move interrupted before it lands leaves the source whole and nothing at its destination (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await lay(disk);
            await disk.folder('.cache');
            const [done, cancel] = withCancel(context);
            cancel();
            expect(
                await code(async () => {
                    await files.move(done, '.npm', '.cache/npm');
                }),
            ).toBe('system.interrupted');
            expect([...(await whole(disk)), await disk.names('.cache')]).toStrictEqual([...wholeAsLaid, []]);
        },
    );
});

async function hazardous(open: () => Promise<Ground>): Promise<readonly [Files, Disk, Disk]> {
    const ground = await open();
    const [files, home] = await fresh(ground, 'home-');
    const outside = new Disk(ground, await ground.folder('outside-'));
    await outside.lay('folder/config', 'theirs', 0o644);
    await home.lay('.npm/_cacache/index', 'index', 0o644);
    await home.lay('.npm/_cacache/content/a1', 'content', 0o644);
    await home.lay('.npm/_cacache/content/b2', 'more', 0o644);
    await home.folder('.cache');
    return [files, home, outside];
}

async function homeWhole(home: Disk): Promise<readonly unknown[]> {
    return [
        (await home.holds('.npm/_cacache/index')).data,
        (await home.holds('.npm/_cacache/content/a1')).data,
        (await home.holds('.npm/_cacache/content/b2')).data,
        await home.names('.cache'),
    ];
}

const homeAsLaid = ['index', 'content', 'more', []];

describe('an erase and a move, as only a real folder holds them', () => {
    afterEach(settled);
    const each = test.each(kernels());

    each(`${hazards}: an erase takes a link under the folder as a name, and what it names is untouched (%s)`, async (_name, open) => {
        const [files, home, outside] = await hazardous(open);
        await home.ground.symlink(outside.at('folder'), home.at('.npm/elsewhere'));
        await files.erase(context, '.npm');
        expect([await home.names('.'), (await outside.holds('folder/config')).data]).toStrictEqual([
            ['.cache'],
            'theirs',
        ]);
    });

    each(
        `${hazards}: a folder that is a link, or behind one, is neither erased nor moved, and what it names is untouched (%s)`,
        async (_name, open) => {
            const [files, home, outside] = await hazardous(open);
            await home.ground.symlink(outside.at('folder'), home.at('go'));
            await home.folder('.local');
            await home.ground.symlink(outside.root, home.at('.local/share'));
            const told = [];
            for (const name of ['go', '.local/share/folder']) {
                told.push(
                    await code(async () => {
                        await files.erase(context, name);
                    }),
                    await code(async () => {
                        await files.move(context, name, '.cache/moved');
                    }),
                );
            }
            expect(told).toStrictEqual(told.map(() => 'system.link'));
            expect([(await outside.holds('folder/config')).data, ...(await homeWhole(home))]).toStrictEqual([
                'theirs',
                ...homeAsLaid,
            ]);
        },
    );

    each(
        `${hazards}: an erase that fails halfway leaves the folder whole or gone, never a part of it at its name (%s)`,
        async (_name, open) => {
            const [files, home] = await hazardous(open);
            await home.lay('.npm/_logs/kept/a.log', 'log', 0o644);
            await home.ground.chmod(home.at('.npm/_logs'), 0o500);
            try {
                const erased = await code(async () => {
                    await files.erase(context, '.npm');
                });
                if ((await home.ground.stat(home.at('.npm'))) !== undefined) {
                    expect(erased).not.toBe('none');
                    expect([...(await homeWhole(home)), (await home.holds('.npm/_logs/kept/a.log')).data]).toStrictEqual([
                        ...homeAsLaid,
                        'log',
                    ]);
                }
            } finally {
                for (const kept of ['.npm/_logs']) {
                    if ((await home.ground.stat(home.at(kept))) !== undefined) {
                        await home.ground.chmod(home.at(kept), 0o700);
                    }
                }
            }
        },
    );

    each(
        `${hazards}: a folder is known by what it is: a name under it is under a link to it, and never under a folder it only names (%s)`,
        async (_name, open) => {
            const [files, home, outside] = await hazardous(open);
            await home.ground.symlink(home.at('.npm'), home.at('.cache/elsewhere'));
            await home.ground.symlink(home.at('.npm'), home.at('go'));
            const cases = [
                ['.npm/_cacache/not/yet', ['.cache/elsewhere']],
                ['.cache/elsewhere/npm', ['.npm']],
                ['go/npm', ['.npm']],
                ['.cache/npm', ['go']],
            ] as const;
            const told = [];
            for (const [name, folders] of cases) {
                told.push(await files.under(context, name, folders));
            }
            expect([...told, (await outside.holds('folder/config')).data]).toStrictEqual([
                true,
                false,
                false,
                false,
                'theirs',
            ]);
        },
    );

    each(`${hazards}: a move of a folder that holds a link is refused before anything is copied (%s)`, async (_name, open) => {
        const [files, home, outside] = await hazardous(open);
        await home.ground.symlink(outside.at('folder'), home.at('.npm/_cacache/elsewhere'));
        expect(
            await code(async () => {
                await files.move(context, '.npm', '.cache/npm');
            }),
        ).toBe('system.link');
        expect([(await outside.holds('folder/config')).data, ...(await homeWhole(home))]).toStrictEqual([
            'theirs',
            ...homeAsLaid,
        ]);
    });

    each(
        `${hazards}: a move of a folder that holds a file of two names is refused before anything is copied (%s)`,
        async (_name, open) => {
            const [files, home] = await hazardous(open);
            await home.ground.link(home.at('.npm/_cacache/index'), home.at('.npm/_cacache/second'));
            expect(
                await code(async () => {
                    await files.move(context, '.npm', '.cache/npm');
                }),
            ).toBe('system.two-names');
            expect(await homeWhole(home)).toStrictEqual(homeAsLaid);
        },
    );

    each(
        `${hazards}: a move interrupted between two files leaves the source whole and nothing of its own behind (%s)`,
        async (_name, open) => {
            const [files, home] = await hazardous(open);
            const left = { count: 3 };
            expect(
                await code(async () => {
                    await files.move(midway(left), '.npm', '.cache/npm');
                }),
            ).toBe('system.interrupted');
            expect([left.count, ...(await homeWhole(home))]).toStrictEqual([0, ...homeAsLaid]);
        },
    );
});
