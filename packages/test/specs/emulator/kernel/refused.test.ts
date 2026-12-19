import { integration } from '../kernel.specification.ts';
import { ending, grounded, owner, systems } from './__setup__/grounded.ts';

const refused = (count: number): string[] => Array.from({ length: count }, () => 'refused');

// invariant: what no kernel case has proven is refused with a sentence, never answered by guess: an open flag outside
// the named set, a name or a link text past the limits, a name Darwin folds otherwise than by ASCII, a trailing slash,
// the three high mode bits, a sticky folder's names, an owner foreign to the machine's one account, a pipe opened to
// wait, and an answer through a branch no case names.
describe('refused', () => {
    test.each(systems)(
        '$name: an open flag outside the named set, a fourth access, or a folder made by an open',
        async (at) => {
            // Given - a machine of the system, its door loaded
            const result = await integration.call(async (machines) => {
                const { door, held } = await grounded(at, machines);
                const { O_CREAT, O_DIRECTORY, O_NOFOLLOW, O_NONBLOCK, O_RDWR, O_WRONLY } =
                    door.constants;

                // When - O_TRUNC by its number, the access O_WRONLY|O_RDWR, and O_CREAT|O_DIRECTORY are asked
                return [
                    await ending(
                        async () => await door.openat(held, 'file', O_WRONLY + at.truncate, 0),
                    ),
                    await ending(
                        async () =>
                            await door.openat(held, 'file', O_WRONLY + O_RDWR + O_NONBLOCK, 0),
                    ),
                    await ending(
                        async () =>
                            await door.openat(
                                held,
                                'made',
                                O_CREAT + O_DIRECTORY + O_NOFOLLOW,
                                0o700,
                            ),
                    ),
                ];
            });

            // Then - each is refused as refused
            expect(result.value).toStrictEqual(refused(3));
        },
    );

    test.each(systems)(
        '$name: a name past 255 bytes, a link text past 1023, and a lone surrogate',
        async (at) => {
            // Given - a machine of the system, its door loaded
            const result = await integration.call(async (machines) => {
                const { door, held, kernel } = await grounded(at, machines);

                // When - each is handed to the door or the boot
                return [
                    await ending(async () => await door.mkdirat(held, 'n'.repeat(256), 0o700)),
                    await ending(async () => await door.symlinkat(held, 'link', 't'.repeat(1024))),
                    await ending(async () => await door.mkdirat(held, '\uD800', 0o700)),
                    await ending(
                        async () => await kernel.boot.mkdir(`${at.root}/${'n'.repeat(256)}`, 0o700),
                    ),
                ];
            });

            // Then - each is refused as refused
            expect(result.value).toStrictEqual(refused(4));
        },
    );

    test.each(systems)(
        '$name: a write past the farthest place a case proves is refused, nothing filled',
        async (at) => {
            // Given - a machine of the system, its file opened to write
            const result = await integration.call(async (machines) => {
                const { door, held, kernel } = await grounded(at, machines);
                const { O_NOFOLLOW, O_RDWR } = door.constants;
                const opened = await door.openat(held, 'file', O_RDWR + O_NOFOLLOW, 0);
                const fd = 'value' in opened ? opened.value : -1;

                // When - a byte is written one past a mebibyte, then far past it
                const told = [
                    await ending(
                        async () =>
                            await kernel.boot.write(fd, new TextEncoder().encode('x'), 1_048_577),
                    ),
                    await ending(
                        async () =>
                            await kernel.boot.write(fd, new TextEncoder().encode('x'), 2 ** 40),
                    ),
                ];
                const stat = await kernel.boot.fstat(fd);
                return { size: 'value' in stat ? stat.value.size : -1, told };
            });

            // Then - each is refused as refused, and the file is as it was
            expect(result.value.told).toStrictEqual(refused(2));
            expect(result.value.size).toBe(4);
        },
    );

    test.each(systems)('$name: a trailing slash is refused, never taken away', async (at) => {
        // Given - a machine of the system, its door loaded
        const result = await integration.call(async (machines) => {
            const { door, held, kernel } = await grounded(at, machines);

            // When - a path that ends in a slash is handed to the boot and the door
            return [
                await ending(async () => await kernel.boot.mkdir(`${at.root}/made/`, 0o700)),
                await ending(async () => await kernel.boot.rm(`${at.root}/file/`)),
                await ending(async () => await kernel.boot.stat(`${at.root}/file/`)),
                await ending(async () => await door.fstatat(held, 'file/', 0)),
            ];
        });

        // Then - each is refused as refused
        expect(result.value).toStrictEqual(refused(4));
    });

    test.each(systems)('$name: the three high mode bits, wherever a mode is given', async (at) => {
        // Given - a machine of the system, its door loaded
        const result = await integration.call(async (machines) => {
            const { door, held, kernel, machine } = await grounded(at, machines);
            const { O_CREAT, O_NOFOLLOW, O_WRONLY } = door.constants;

            // When - a sticky, a set-group or a set-user bit is given to each verb that takes a mode, and to a lay
            return [
                await ending(async () => await door.mkdirat(held, 'sticky', 0o1700)),
                await ending(
                    async () =>
                        await door.openat(held, 'made', O_WRONLY + O_CREAT + O_NOFOLLOW, 0o4600),
                ),
                await ending(async () => await door.fchmodat(held, 'file', 0o2600)),
                await ending(async () => await kernel.boot.chmod(`${at.root}/file`, 0o1600)),
                await ending(async () => await kernel.boot.mkdir(`${at.root}/sticky`, 0o1700)),
                await ending(() => {
                    machine.lay(`${at.root}-more`, { sticky: { folder: {}, mode: 0o1777 } }, owner);
                }),
            ];
        });

        // Then - each is refused as refused
        expect(result.value).toStrictEqual(refused(6));
    });

    test.each(systems)(
        '$name: a sticky folder name is neither taken, renamed, replaced, nor followed',
        async (at) => {
            // Given - a machine of the system, its temporary folder held
            const result = await integration.call(async (machines) => {
                const { door, kernel, sticky } = await grounded(at, machines);

                // When - a link is made in it, then its names are taken, renamed, replaced and followed
                return [
                    await ending(async () => await door.symlinkat(sticky, 'here', 'spwn-r')),
                    await ending(async () => await door.unlinkat(sticky, 'here', 0)),
                    await ending(async () => await door.renameat(sticky, 'spwn-r', 'moved', 0)),
                    await ending(
                        async () => await door.renameat(sticky, 'spwn-r-door', 'spwn-r', 0),
                    ),
                    await ending(async () => await kernel.boot.rm(`${at.sticky}/here`)),
                    await ending(async () => await kernel.boot.stat(`${at.sticky}/here/file`)),
                ];
            });

            // Then - the link is made, and every other call is refused as refused
            expect(result.value).toStrictEqual(['answered', ...refused(5)]);
        },
    );

    test.each(systems)(
        '$name: an owner other than the machine account, laid or as a process',
        async (at) => {
            // Given - a machine of the system, laid for one account
            const result = await integration.call(async (machines) => {
                const { machine } = await grounded(at, machines);

                // When - root and another user are given as owners and as processes
                return [
                    await ending(() => {
                        machine.lay(`${at.root}-root`, {}, { uid: 0 });
                    }),
                    await ending(() => {
                        machine.lay(`${at.root}-other`, {}, { gid: 20, uid: 502 });
                    }),
                    await ending(() => machine.process({ uid: 0 })),
                    await ending(() => machine.process({ gid: 20, uid: 502 })),
                ];
            });

            // Then - each is refused as refused
            expect(result.value).toStrictEqual(refused(4));
        },
    );

    test.each(systems)(
        '$name: an answer through a branch no kernel case names is refused with its branch',
        async (at) => {
            // Given - a machine of the system, a pipe opened without waiting
            const result = await integration.call(async (machines) => {
                const { door, held, kernel } = await grounded(at, machines);
                const { O_NONBLOCK, O_RDONLY } = door.constants;
                const pipe = await door.openat(held, 'pipe', O_RDONLY + O_NONBLOCK, 0);
                if ('errno' in pipe) {
                    throw new Error('the pipe did not open');
                }

                // When - the pipe, whose flush no case names a refusal of, is flushed
                return await ending(async () => await kernel.boot.fsync(pipe.value));
            });

            // Then - it is refused with its branch
            expect(result.value).toBe(
                `refused: nobody has proven what boot.fsync answers on ${at.name} here (boot.fsync/EINVAL): add a kernel case`,
            );
        },
    );

    test.each(systems)(
        '$name: a pipe opened to wait for its other end is refused, never thrown plainly',
        async (at) => {
            // Given - a machine of the system, its door loaded
            const result = await integration.call(async (machines) => {
                const { door, held } = await grounded(at, machines);

                // When - the pipe is opened without O_NONBLOCK
                return await ending(
                    async () => await door.openat(held, 'pipe', door.constants.O_RDONLY, 0),
                );
            });

            // Then - it is refused as refused
            expect(result.value).toBe('refused');
        },
    );

    test('darwin: a name outside ASCII is refused, since its foldings are refused', async () => {
        // Given - a machine of Darwin, its door loaded
        const names = ['é', 'é', 'STRASSE', 'straße', 'ς', 'σ'];
        const result = await integration.call(async (machines) => {
            const { door, held } = await grounded(systems[1], machines);

            // When - a folder is made at each form of é, at STRASSE and straße, and at both sigmas
            const told: string[] = [];
            for (const name of names) {
                told.push(await ending(async () => await door.mkdirat(held, name, 0o700)));
            }
            return told;
        });

        // Then - the ASCII name alone is answered
        expect(result.value).toStrictEqual([...refused(2), 'answered', ...refused(3)]);
    });
});
