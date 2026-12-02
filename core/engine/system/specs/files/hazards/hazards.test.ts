import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Files } from '../../../contract/files.ts';
import { zip } from '../__setup__/archives.ts';
import { bytes, code, context, Disk, filesOf, fresh, kernels, settled, text } from '../__setup__/disk.ts';
import type { Ground } from '../__setup__/disk.ts';

const title = 'testTheDoorHoldsWhatOnlyARealFolderHolds';
const none = { sum: '', there: false };

async function hazardous(open: () => Promise<Ground>): Promise<readonly [Files, Disk, Disk]> {
    const ground = await open();
    const [files, home] = await fresh(ground, 'home-');
    const outside = new Disk(ground, await ground.folder('outside-'));
    await outside.lay('target', 'theirs', 0o644);
    await outside.lay('folder/config', 'theirs', 0o644);
    return [files, home, outside];
}

// value: what the folder outside holds, which no act on the home may change.
async function untouched(outside: Disk): Promise<readonly unknown[]> {
    return [
        (await outside.holds('target')).data,
        (await outside.holds('folder/config')).data,
        await outside.names('folder'),
    ];
}

const asLaid = ['theirs', 'theirs', ['config']];

async function link(disk: Disk, target: string, name: string): Promise<void> {
    await disk.ground.symlink(target, disk.at(name));
}

function fifo(path: string): void {
    if (Bun.spawnSync(['mkfifo', '-m', '0644', path]).exitCode !== 0) {
        throw new Error(`no pipe could be made at ${path}`);
    }
}

describe('what only a real folder holds', () => {
    afterEach(settled);
    const all = kernels();
    const each = test.each(all);
    const real = all.filter(([name]) => name === 'real');

    each(
        `${title}: a folder discarded removes a link under it as a name, and never what it points to (%s)`,
        async (_name, open) => {
            const [files, home, outside] = await hazardous(open);
            await home.lay('spwn/kept', 'ours', 0o644);
            await link(home, outside.at('folder'), 'spwn/folder');
            await link(home, outside.at('target'), 'spwn/target');
            await files.discard(context, 'spwn');
            expect([await home.names('.'), ...(await untouched(outside))]).toStrictEqual([[], ...asLaid]);
        },
    );

    each(`${title}: a link is neither discarded as a folder nor traded (%s)`, async (_name, open) => {
        const [files, home, outside] = await hazardous(open);
        await home.lay('Spwn.app/version', '1', 0o644);
        await link(home, outside.at('folder'), 'linked');
        const told = [
            await code(async () => {
                await files.discard(context, 'linked');
            }),
            await code(async () => {
                await files.exchange(context, 'Spwn.app', 'linked');
            }),
        ];
        expect([...told, (await home.holds('Spwn.app/version')).data, ...(await untouched(outside))]).toStrictEqual(
            ['system.link', 'system.link', '1', ...asLaid],
        );
    });

    each(
        `${title}: a link is unlinked only when it holds the target said, and what it points to stays (%s)`,
        async (_name, open) => {
            const [files, home, outside] = await hazardous(open);
            await home.folder('bin');
            await link(home, outside.at('target'), 'bin/ours');
            await link(home, outside.at('folder'), 'bin/theirs');
            const elsewhere = await code(async () => {
                await files.unlink(context, 'bin/theirs', outside.at('target'));
            });
            await files.unlink(context, 'bin/ours', outside.at('target'));
            expect([elsewhere, await home.names('bin'), ...(await untouched(outside))]).toStrictEqual([
                'system.elsewhere',
                ['theirs'],
                ...asLaid,
            ]);
        },
    );

    each(`${title}: a link at the file is neither read nor replaced (%s)`, async (_name, open) => {
        const [files, home, outside] = await hazardous(open);
        await link(home, outside.at('target'), 'config');
        const told = [
            await code(async () => await files.read(context, 'config', 1024)),
            await code(async () => {
                await files.write(context, 'config', bytes('ours'), 0o644, none);
            }),
            await code(async () => {
                await files.remove(context, 'config', none);
            }),
        ];
        expect([...told, ...(await untouched(outside))]).toStrictEqual([
            'system.link',
            'system.link',
            'system.link',
            ...asLaid,
        ]);
    });

    each(
        `${title}: a link anywhere on the way to the file is refused, and what it names is untouched (%s)`,
        async (_name, open) => {
            const [files, home, outside] = await hazardous(open);
            await home.folder('.config');
            await link(home, outside.at('folder'), '.config/git');
            const told = [
                await code(async () => await files.read(context, '.config/git/config', 1024)),
                await code(async () => {
                    await files.write(context, '.config/git/new', bytes('ours'), 0o644, none);
                }),
                await code(async () => {
                    await files.unpack(context, zip({ body: 'x', name: 'a' }), '.config/git/skill', {});
                }),
            ];
            expect([...told, ...(await untouched(outside))]).toStrictEqual([
                'system.link',
                'system.link',
                'system.link',
                ...asLaid,
            ]);
        },
    );

    each(
        `${title}: a folder that is a link, or behind one, is neither listed nor made through (%s)`,
        async (_name, open) => {
            const [files, home, outside] = await hazardous(open);
            await home.folder('.spwn');
            await link(home, outside.at('folder'), '.spwn/settings');
            const told = [];
            for (const name of ['.spwn/settings', '.spwn/settings/deep']) {
                told.push(
                    await code(async () => await files.list(context, name)),
                    await code(async () => {
                        await files.make(context, name);
                    }),
                );
            }
            expect([...told, ...(await untouched(outside))]).toStrictEqual([
                ...told.map(() => 'system.link'),
                ...asLaid,
            ]);
        },
    );

    each(`${title}: a dangling link is refused, and nothing is made through it (%s)`, async (_name, open) => {
        const [files, home, outside] = await hazardous(open);
        await link(home, outside.at('made'), 'config');
        expect(
            await code(async () => {
                await files.write(context, 'config', bytes('ours'), 0o644, none);
            }),
        ).toBe('system.link');
        expect((await outside.holds('made')).file).toBe(false);
    });

    each(
        `${title}: a file of two names is neither read nor written, and both are left on their bytes (%s)`,
        async (_name, open) => {
            const [files, home, outside] = await hazardous(open);
            await home.lay('theirs', 'theirs', 0o644);
            await home.ground.link(home.at('theirs'), home.at('authorized_keys'));
            const seen = { sum: 'theirs', there: true };
            const read = await code(async () => await files.read(context, 'authorized_keys', 1024));
            const told = [
                read,
                await code(async () => {
                    await files.write(context, 'authorized_keys', bytes('ours'), 0o600, seen);
                }),
                await code(async () => {
                    await files.remove(context, 'authorized_keys', seen);
                }),
            ];
            expect([...told, (await home.holds('authorized_keys')).data, ...(await untouched(outside))]).toStrictEqual([
                'system.two-names',
                'system.two-names',
                'system.two-names',
                'theirs',
                ...asLaid,
            ]);
        },
    );

    each(`${title}: a folder others can write is refused for a write and a removal (%s)`, async (_name, open) => {
        const [files, home] = await hazardous(open);
        await home.lay('shared/file', 'one', 0o644);
        await home.ground.chmod(home.at('shared'), 0o777);
        const read = await files.read(context, 'shared/file', 1024);
        const told = [
            await code(async () => {
                await files.write(context, 'shared/file', bytes('two'), 0o644, read.seen);
            }),
            await code(async () => {
                await files.remove(context, 'shared/file', read.seen);
            }),
        ];
        expect(told).toStrictEqual(['system.open-folder', 'system.open-folder']);
    });

    if (real.length > 0) {
        test.each(real)(`${title}: a pipe is no file, and nothing waits on it (%s)`, async (_name, open) => {
            const [files, home] = await hazardous(open);
            fifo(home.at('pipe'));
            fifo(home.at('folder'));
            const told = [
                await code(async () => await files.read(context, 'pipe', 1024)),
                await code(async () => {
                    await files.write(context, 'pipe', bytes('x'), 0o644, none);
                }),
                await code(async () => await files.read(context, 'folder/inside', 1024)),
            ];
            expect(told).toStrictEqual(['system.not-a-file', 'system.not-a-file', 'system.no-folder']);
        });
    }

    each(`${title}: a root that is a link holds the folder it names (%s)`, async (_name, open) => {
        const ground = await open();
        const real = new Disk(ground, await ground.folder('real-'));
        await real.lay('config', 'mine', 0o644);
        const at = await ground.folder('at-');
        await ground.symlink(real.root, `${at}/home`);
        const files = await filesOf(ground, `${at}/home`);
        expect(text((await files.read(context, 'config', 1024)).bytes)).toBe('mine');
    });

    each(
        `${title}: a root swapped for a link after it was opened is still the folder that was opened (%s)`,
        async (_name, open) => {
            // Given - a home opened, then moved aside, and a link to the folder outside put at its name
            const [files, home, outside] = await hazardous(open);
            await home.lay('config', 'mine', 0o644);
            const moved = new Disk(home.ground, `${home.root}.moved`);
            await home.ground.rename(home.root, moved.root);
            await home.ground.symlink(outside.root, home.root);

            // When - it is read, written, removed from and unpacked into
            const read = text((await files.read(context, 'config', 1024)).bytes);
            const told = [
                await code(async () => await files.read(context, 'target', 1024)),
                await code(async () => {
                    await files.write(context, 'made', bytes('ours'), 0o644, none);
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

    each(
        `${title}: a root replaced by another folder of its name is still the folder that was opened (%s)`,
        async (_name, open) => {
            const [files, home] = await hazardous(open);
            await home.lay('config', 'mine', 0o644);
            await home.ground.rename(home.root, `${home.root}.moved`);
            await home.ground.mkdir(home.root, 0o700);
            await home.lay('config', "another's", 0o644);
            expect(text((await files.read(context, 'config', 1024)).bytes)).toBe('mine');
        },
    );

    if (real.length > 0) {
        test.each(real)(
            `${title}: a folder swapped for a link and back while it is read and written never lets one through (%s)`,
            async (_name, open) => {
                // Given - a folder of the home, swapped for a link outside and back by another, over and over
                const [files, home, outside] = await hazardous(open);
                await home.lay('folder/config', 'ours', 0o644);
                const state = { stop: false, turns: 0 };
                const swapping = async (): Promise<void> => {
                    while (!state.stop) {
                        await home.ground.rename(home.at('folder'), home.at('kept'));
                        await link(home, outside.at('folder'), 'folder');
                        await home.ground.remove(home.at('folder'));
                        await home.ground.rename(home.at('kept'), home.at('folder'));
                        state.turns += 1;
                    }
                };

                // When - the file is read and a file written beside it, while it swaps
                const reading = async (): Promise<number> => {
                    let through = 0;
                    for (let turn = 0; turn < 500; turn += 1) {
                        const read = await files.read(context, 'folder/config', 1024).catch(() => undefined);
                        through += read !== undefined && text(read.bytes) === 'theirs' ? 1 : 0;
                        await files.write(context, 'folder/made', bytes('ours'), 0o644, none).catch(() => undefined);
                    }
                    state.stop = true;
                    return through;
                };
                const [through] = await Promise.all([reading(), swapping()]);

                // Then - no read went through the link, the folder was swapped, and nothing outside changed
                expect([through, state.turns > 0, ...(await untouched(outside))]).toStrictEqual([0, true, ...asLaid]);
            },
        );

        test.each(real)(
            `${title}: a folder another holds keeps a write out until it is let go, and a done context ends the wait (%s)`,
            async (_name, open) => {
                // Given - the home held by a lock another took
                const [files, home] = await hazardous(open);
                const { door, kernel } = home.ground;
                const opened = await kernel.boot.openFolder(home.root);
                if ('errno' in opened) {
                    throw new Error('the home cannot be opened');
                }
                const holder = opened.value;
                await door.flock(holder, door.constants.LOCK_EX + door.constants.LOCK_NB);

                // When - a write waits 200 ms, then another waits while the lock is let go after 50 ms
                const [waited, cancel] = withCancel(context);
                const timer = setTimeout(cancel, 200);
                const held = await code(async () => {
                    await files.write(waited, 'config', bytes('ours'), 0o644, none);
                });
                clearTimeout(timer);
                const landedWhileHeld = (await home.holds('config')).file;
                const ended = files.write(context, 'config', bytes('ours'), 0o644, none);
                await Bun.sleep(50);
                await door.flock(holder, door.constants.LOCK_UN);
                await ended;
                await kernel.boot.close(holder);

                // Then - the first was interrupted and left nothing, the second landed once let go
                expect([held, landedWhileHeld, (await home.holds('config')).data]).toStrictEqual([
                    'system.interrupted',
                    false,
                    'ours',
                ]);
            },
        );
    }

    each(
        `${title}: a link at a folder is neither listed nor discarded, and what it names is untouched (%s)`,
        async (_name, open) => {
            const [files, home, outside] = await hazardous(open);
            await home.folder('agents');
            await link(home, outside.at('folder'), 'agents/neo');
            const told = [
                await code(async () => await files.list(context, 'agents/neo')),
                await code(async () => {
                    await files.discard(context, 'agents/neo');
                }),
            ];
            expect([...told, await files.list(context, 'agents'), ...(await untouched(outside))]).toStrictEqual([
                'system.link',
                'system.link',
                ['neo'],
                ...asLaid,
            ]);
        },
    );

    each(`${title}: a link on the way to a folder is refused for a list and a discard (%s)`, async (_name, open) => {
        const [files, home, outside] = await hazardous(open);
        await link(home, outside.root, 'agents');
        const told = [
            await code(async () => await files.list(context, 'agents/folder')),
            await code(async () => {
                await files.discard(context, 'agents/folder');
            }),
        ];
        expect([...told, ...(await untouched(outside))]).toStrictEqual(['system.link', 'system.link', ...asLaid]);
    });

    each(
        `${title}: a link under a discarded folder is taken itself, and what it names is untouched (%s)`,
        async (_name, open) => {
            const [files, home, outside] = await hazardous(open);
            await home.lay('agents/neo/agent.yaml', 'x', 0o644);
            await link(home, outside.at('folder'), 'agents/neo/playbooks');
            await link(home, outside.at('target'), 'agents/neo/SOUL.md');
            await files.discard(context, 'agents/neo');
            expect([await home.names('agents'), ...(await untouched(outside))]).toStrictEqual([[], ...asLaid]);
        },
    );

    each(`${title}: a folder in a folder others can write is not discarded (%s)`, async (_name, open) => {
        const [files, home] = await hazardous(open);
        await home.lay('shared/neo/agent.yaml', 'x', 0o644);
        await home.ground.chmod(home.at('shared'), 0o777);
        expect(
            await code(async () => {
                await files.discard(context, 'shared/neo');
            }),
        ).toBe('system.open-folder');
        expect((await home.holds('shared/neo/agent.yaml')).data).toBe('x');
    });

    if (real.length > 0) {
        test.each(real)(
            `${title}: a pipe under a folder is listed by its name, is no folder, and nothing waits on it (%s)`,
            async (_name, open) => {
                const [files, home] = await hazardous(open);
                await home.folder('agents');
                fifo(home.at('agents/pipe'));
                expect([
                    await files.list(context, 'agents'),
                    await code(async () => await files.list(context, 'agents/pipe')),
                ]).toStrictEqual([['pipe'], 'system.no-folder']);
            },
        );
    }

    each(
        `${title}: a write and a removal leave no lock and no file of their own behind (%s)`,
        async (_name, open) => {
            const [files, home] = await hazardous(open);
            await home.lay('.zshrc', 'export A=1\n', 0o644);
            const read = await files.read(context, '.zshrc', 1024);
            await files.write(context, '.zshrc', bytes('export A=2\n'), 0o644, read.seen);
            const stale = await code(async () => {
                await files.write(context, '.zshrc', bytes('stale'), 0o644, read.seen);
            });
            expect([stale, await home.names('.')]).toStrictEqual(['system.changed', ['.zshrc']]);
        },
    );
});
