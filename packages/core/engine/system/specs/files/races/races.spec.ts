import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import { bytes, code, context } from '../../../__tests__/files/disk.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { once, raced } from '../../../__tests__/files/races/raced.ts';
import { integration, marked } from '../files.specification.ts';

const none = { sum: '', there: false };
// value: what a race does at the step it waits for, set by each test once its folders are laid.
type Later = { act: (name: string) => Promise<void> };

describe('races', () => {
    test.each(kernels(marked))(
        'a folder swapped in at the name a discard moved it to is put back, and nothing of either goes (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder, and another that swaps a folder of its own in at the name it is moved to
                const ground = await open(kernelName, machines);
                const later: Later = { act: async () => undefined };
                const [files, home] = await raced(
                    ground,
                    once(
                        'fstatat',
                        (name) => name.startsWith('.cache.spwn-'),
                        async (name) => {
                            await later.act(name);
                        },
                    ),
                );
                await home.lay('cache/a', 'ours', 0o644);
                later.act = async (name) => {
                    await ground.rename(home.at(name), home.at('kept'));
                    await home.lay(`${name}/b`, 'theirs', 0o644);
                };

                // When - it is discarded
                const told = await code(async () => {
                    await files.discard(context, 'cache');
                });
                return [told, await home.dataOf('cache/b'), await home.dataOf('kept/a')];
            });

            // Then - the discard is refused, the folder swapped in is back at its name, and the folder moved keeps its file
            expect(result.value).toStrictEqual(['system.changed', 'theirs', 'ours']);
        },
    );

    test.each(kernels(marked))(
        'a folder swapped between the sight of its name and its opening is not discarded (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder, and another that swaps a folder of its own in as it is opened, and back as it is moved
                const ground = await open(kernelName, machines);
                const later: Later = { act: async () => undefined };
                const steps = { back: false, in: false };
                const [files, home] = await raced(ground, async (verb, name) => {
                    if (verb === 'openat' && name === 'cache' && !steps.in) {
                        steps.in = true;
                        await later.act('in');
                    }
                    if (verb === 'renameat' && name === 'cache' && !steps.back) {
                        steps.back = true;
                        await later.act('back');
                    }
                });
                await home.lay('cache/a', 'ours', 0o644);
                later.act = async (step) => {
                    if (step === 'in') {
                        await ground.rename(home.at('cache'), home.at('kept'));
                        await home.lay('cache/b', 'theirs', 0o644);
                        return;
                    }
                    await ground.rename(home.at('cache'), home.at('swapped'));
                    await ground.rename(home.at('kept'), home.at('cache'));
                };

                // When - it is discarded
                const told = await code(async () => {
                    await files.discard(context, 'cache');
                });
                return [told, await home.dataOf('cache/b'), await home.dataOf('kept/a')];
            });

            // Then - the discard is refused, and both folders keep their files
            expect(result.value).toStrictEqual(['system.changed', 'theirs', 'ours']);
        },
    );

    test.each(kernels(marked))(
        'a file put at the name once it was held, while the write lands, is not replaced (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file read, and another that puts a file of its own at its name as the write lands
                const ground = await open(kernelName, machines);
                const later: Later = { act: async () => undefined };
                const [files, home] = await raced(
                    ground,
                    once(
                        'fstatat',
                        (name) => name === 'config',
                        async (name) => {
                            await later.act(name);
                        },
                    ),
                );
                await home.lay('config', 'mine', 0o644);
                const read = await files.read(context, 'config', 1024);
                later.act = async () => {
                    await home.lay('other', 'theirs', 0o644);
                    await ground.rename(home.at('other'), home.at('config'));
                };

                // When - it is written
                const told = await code(async () => {
                    await files.write(context, 'config', {
                        data: bytes('ours'),
                        mode: 0o644,
                        seen: read.seen,
                    });
                });
                return [told, await home.dataOf('config'), await home.names('.')];
            });

            // Then - the write is refused, the file put there stays, and nothing of the write is left
            expect(result.value).toStrictEqual(['system.changed', 'theirs', ['config']]);
        },
    );

    test.each(kernels(marked))(
        'a file put at a name nothing held, just before the new file lands there, is not replaced (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - no file at the name, and another that puts one there as the write lands
                const ground = await open(kernelName, machines);
                const later: Later = { act: async () => undefined };
                const [files, home] = await raced(
                    ground,
                    once(
                        'renameat',
                        (name) => name.startsWith('.config.spwn-'),
                        async (name) => {
                            await later.act(name);
                        },
                    ),
                );
                later.act = async () => {
                    await home.lay('config', 'theirs', 0o644);
                };

                // When - a new file is written there
                const told = await code(async () => {
                    await files.write(context, 'config', {
                        data: bytes('ours'),
                        mode: 0o644,
                        seen: none,
                    });
                });
                return [told, await home.dataOf('config'), await home.names('.')];
            });

            // Then - the write is refused, the file put there stays, and nothing of the write is left
            expect(result.value).toStrictEqual(['system.changed', 'theirs', ['config']]);
        },
    );

    test.each(kernels(marked))(
        'a file of the source changed once its copy was summed stays where it was, and is named (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder, and another that changes its file once its copy is summed
                const ground = await open(kernelName, machines);
                const later: Later = { act: async () => undefined };
                const [files, home] = await raced(
                    ground,
                    once(
                        'renameat',
                        (name) => name.startsWith('.to.spwn-'),
                        async (name) => {
                            await later.act(name);
                        },
                    ),
                );
                await home.lay('from/a', 'ours', 0o644);
                later.act = async () => {
                    await home.lay('from/a', 'changed', 0o644);
                };

                // When - it is moved
                const told = await code(async () => {
                    await files.move(context, 'from', 'to');
                });
                return [told, await home.dataOf('from/a'), await home.dataOf('to/a')];
            });

            // Then - the move says what changed, which stays at the source, and the copy landed
            expect(result.value).toStrictEqual(['system.changed', 'changed', 'ours']);
        },
    );

    test.each(kernels(marked))(
        'a file of the source given a second name after the folder was walked is not copied (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder, and another that gives its file a second name once it is walked
                const ground = await open(kernelName, machines);
                const later: Later = { act: async () => undefined };
                const [files, home] = await raced(
                    ground,
                    once(
                        'mkdirat',
                        (name) => name.startsWith('.to.spwn-'),
                        async (name) => {
                            await later.act(name);
                        },
                    ),
                );
                await home.lay('from/a', 'ours', 0o644);
                later.act = async () => {
                    await ground.link(home.at('from/a'), home.at('from/second'));
                };

                // When - it is moved
                const told = await code(async () => {
                    await files.move(context, 'from', 'to');
                });
                return [told, await home.dataOf('from/a'), await home.names('.')];
            });

            // Then - the move is refused, and the source is whole, nothing landed
            expect(result.value).toStrictEqual(['system.changed', 'ours', ['from']]);
        },
    );

    test.each(kernels(marked))(
        'a copy that does not read back as its source does not land, and the source stays whole (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder, and another that changes the copy of its file as it is read back
                const ground = await open(kernelName, machines);
                const later: Later = { act: async () => undefined };
                let opened = 0;
                const [files, home] = await raced(ground, async (verb, name, flags) => {
                    if (
                        verb === 'openat' &&
                        name === 'a' &&
                        flags ===
                            ground.door.constants.O_RDONLY +
                                ground.door.constants.O_NOFOLLOW +
                                ground.door.constants.O_NONBLOCK
                    ) {
                        opened += 1;
                        if (opened === 2) {
                            await later.act(name);
                        }
                    }
                });
                await home.lay('from/a', 'ours', 0o644);
                later.act = async () => {
                    const names = await home.names('.');
                    const copy = names.find((one) => one.startsWith('.to.spwn-')) ?? '';
                    await home.lay(`${copy}/a`, 'not ours', 0o644);
                };

                // When - it is moved
                const told = await code(async () => {
                    await files.move(context, 'from', 'to');
                });
                return [told, await home.dataOf('from/a'), await home.names('.')];
            });

            // Then - the move fails, nothing landed, and the source is whole
            expect(result.value).toStrictEqual(['system.failed', 'ours', ['from']]);
        },
    );

    test.each(kernels(marked))(
        'a file swapped for a link between its judging and its opening is not tightened, nor what the link names (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file at 0644, a loose one at 0666, and another that links its name to the loose one as it opens
                const ground = await open(kernelName, machines);
                const later: Later = { act: async () => undefined };
                const [files, home] = await raced(
                    ground,
                    once(
                        'openat',
                        (name) => name === 'config',
                        async () => {
                            await later.act('config');
                        },
                    ),
                );
                await home.lay('config', 'ours', 0o644);
                await home.lay('loose', 'theirs', 0o666);
                later.act = async () => {
                    await ground.rename(home.at('config'), home.at('kept'));
                    await ground.symlink(home.at('loose'), home.at('config'));
                };

                // When - it is tightened
                const told = await code(async () => {
                    await files.tighten(context, 'config');
                });
                return [told, await home.modeOf('loose'), await home.modeOf('kept')];
            });

            // Then - refused as a link, and both files keep their modes
            expect(result.value).toStrictEqual(['system.link', 0o666, 0o644]);
        },
    );

    test.each(kernels(marked))(
        'a folder whose own folder another holds is not discarded, and a done context ends the wait (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder in a home another holds by a lock, and a context already done
                const ground = await open(kernelName, machines);
                const [files, home] = await raced(ground, async () => undefined);
                await home.lay('cache/a', 'ours', 0o644);
                const holder = await ground.kernel.boot.openFolder(home.root);
                if ('errno' in holder) {
                    throw new Error('the home cannot be opened');
                }
                const { constants } = ground.door;
                await ground.door.flock(holder.value, constants.LOCK_EX + constants.LOCK_NB);
                const [done, cancel] = withCancel(context);
                cancel();

                // When - it is discarded
                const told = await code(async () => {
                    await files.discard(done, 'cache');
                });
                await ground.kernel.boot.close(holder.value);
                return [told, await home.dataOf('cache/a')];
            });

            // Then - the wait ended, and the folder is whole
            expect(result.value).toStrictEqual(['system.interrupted', 'ours']);
        },
    );
});
