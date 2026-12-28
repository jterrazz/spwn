import { found, held, homed, modeOf, trusted } from '../../../__tests__/files/held/held.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { judged, made as madeBy } from '../../../internal/infrastructure/local/held.ts';
import { integration, marked } from '../files.specification.ts';

describe('held', () => {
    test.each(kernels(marked))(
        '%s: a resumed read checks the file again and reads only the bytes past its mark',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a private file and a reader that counts the bytes its kernel hands back
                const ground = await open(kernelName, machines);
                const state = await ground.folder('held-');
                const path = `${state}/logs/engine.log`;
                await ground.mkdir(`${state}/logs`, 0o700);
                await ground.write(path, 'old\nnew\n');
                const { kernel } = ground;
                let bytes = 0;
                const counted: typeof kernel.boot.read = async (fd, count, into, at) => {
                    const told = await kernel.boot.read(fd, Math.min(3, count), into, at);
                    if ('value' in told) {
                        bytes += told.value.length;
                    }
                    return told;
                };
                const boot = { ...kernel.boot, read: counted };
                const folder = await held({ ...ground, kernel: { ...kernel, boot } }, state);
                if (typeof folder === 'string') {
                    throw new TypeError(folder);
                }
                const logs = await folder.within('logs', false);
                if (typeof logs !== 'object') {
                    throw new TypeError(logs);
                }
                const first = await logs.read('engine.log');
                if (typeof first !== 'object') {
                    throw new TypeError(first);
                }
                const { file } = first;
                bytes = 0;
                const read = async (offset: number) => {
                    const part = await logs.read('engine.log', { file, offset });
                    return typeof part === 'object'
                        ? [part.offset, new TextDecoder().decode(part.bytes), bytes]
                        : part;
                };
                const same = await read(8);
                const tail = await read(4);
                const shorter = await read(10);
                await ground.rename(path, `${path}.old`);
                await ground.write(path, 'replaced');
                const rotated = await read(8);
                await ground.chmod(path, 0o644);
                const refused = await read(8);
                await logs.close();
                await folder.close();
                return { evidence: [same, tail, shorter, rotated, refused, bytes], path };
            });

            // Then - no bytes when caught up, only the suffix, a fresh start for a shorter or different file, and no bytes after a refusal
            expect(result.value.evidence).toStrictEqual([
                [8, '', 0],
                [4, 'new\n', 4],
                [0, 'old\nnew\n', 12],
                [0, 'replaced', 20],
                `refused: ${result.value.path} is not a file of its own`,
                20,
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: the folder of the state is made closed to others, under a home whose folders are its user alone',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a home with no folder of state yet
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                const refused = await trusted(ground, state, home);
                return {
                    evidence: [
                        refused,
                        await modeOf(ground, `${home}/.local`),
                        await modeOf(ground, `${home}/.local/state`),
                        await modeOf(ground, state),
                        await ground.uid(state),
                    ],
                    ground,
                };
            });

            // Then - nothing refuses it, and each folder made on the way is its user's alone
            const { ground } = result.value;
            expect(result.value.evidence).toStrictEqual([
                undefined,
                '700',
                '700',
                '700',
                ground.user,
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a reader finds no folder of state where none stands and makes nothing; one that stands is found, and one under a folder others may write is refused',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a home with no folder of state, then the folder made, then `.local` opened to its group
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                const none = await found(ground, state, home);
                const left = await ground.list(home);
                await trusted(ground, state, home);
                const standing = await found(ground, state, home);
                await ground.chmod(`${home}/.local`, 0o770);
                const exposed = await found(ground, state, home);
                return { evidence: [none, left, standing, exposed], home };
            });

            // Then - none and nothing made, then found, then refused by that folder
            const { home } = result.value;
            expect(result.value.evidence).toStrictEqual([
                false,
                [],
                true,
                `${home}/.local may be written by others, mode 0770: every folder the engine's lies in must be yours or root's, and no one else may write in it`,
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a folder above the state that others may write refuses the start, and nothing is made below it',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a home whose `.local` the group may write
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await ground.mkdir(`${home}/.local`, 0o700);
                await ground.chmod(`${home}/.local`, 0o770);
                const refused = await trusted(ground, state, home);
                return { evidence: [refused, await ground.stat(`${home}/.local/state`)], home };
            });

            // Then - the start is refused by that folder, named, and no folder of state is made
            const { home } = result.value;
            expect(result.value.evidence).toStrictEqual([
                `${home}/.local may be written by others, mode 0770: every folder the engine's lies in must be yours or root's, and no one else may write in it`,
                undefined,
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a home that others may write refuses the start',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a home every user may write
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await ground.chmod(home, 0o777);
                const refused = await trusted(ground, state, home);
                return { evidence: refused, home };
            });

            // Then - the home itself is named
            const { home } = result.value;
            expect(result.value.evidence).toBe(
                `${home} may be written by others, mode 0777: every folder the engine's lies in must be yours or root's, and no one else may write in it`,
            );
        },
    );

    test.each(kernels(marked))(
        '%s: a folder above the state that is a link refuses the start',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a home whose `.local` is a link to a folder elsewhere
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                const elsewhere = `${home}/elsewhere`;
                await ground.mkdir(elsewhere, 0o700);
                await ground.symlink(elsewhere, `${home}/.local`);
                const refused = await trusted(ground, state, home);
                return { evidence: [refused, await ground.stat(`${elsewhere}/state`)], home };
            });

            // Then - the link is named, and nothing is made where it leads
            const { home } = result.value;
            expect(result.value.evidence).toStrictEqual([
                `${home}/.local is a link: every folder the engine's lies in must be yours or root's, and no one else may write in it`,
                undefined,
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a folder on the way that a start beside has just made is read and judged, never refused for being there',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder another start made between this one's read and make, and a folder whose parent is gone
                const ground = await open(kernelName, machines);
                const { home } = await homed(ground);
                await ground.mkdir(`${home}/.local`, 0o700);
                const told = await madeBy(ground.kernel, `${home}/.local`);
                const orphan = await madeBy(ground.kernel, `${home}/gone/state`);
                return {
                    evidence: [typeof told === 'string' ? told : [told.kind, told.uid], orphan],
                    ground,
                    home,
                };
            });

            // Then - the folder made beside is read as a folder of this user's, and a make that cannot be is still said
            const { ground, home } = result.value;
            expect(result.value.evidence).toStrictEqual([
                ['folder', ground.user],
                `${home}/gone/state could not be made: ENOENT`,
            ]);
        },
    );

    test.each(kernels(marked))(
        "%s: a folder on the way owned by another user refuses the start, and root's is accepted",
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - one folder of this user's, read as owned by user 4242, then as owned by root
                const ground = await open(kernelName, machines);
                const { home } = await homed(ground);
                const stat = await madeBy(ground.kernel, home);
                const as = (uid: number): string | undefined =>
                    typeof stat === 'string' ? stat : judged(ground.user, home, { ...stat, uid });
                return { evidence: [as(4242), as(0)], home };
            });

            // Then - another user's folder is refused by its owner, named; root's is judged like the user's own
            const { home } = result.value;
            expect(result.value.evidence).toStrictEqual([
                `${home} is owned by user 4242: every folder the engine's lies in must be yours or root's, and no one else may write in it`,
                undefined,
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a folder of state that is not under its home refuses the start',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a state folder placed beside the home, not in it
                const ground = await open(kernelName, machines);
                const { home } = await homed(ground);
                const refused = await trusted(ground, '/tmp/spwn-next', home);
                return { evidence: refused, home };
            });

            // Then - it is refused as no folder of that home
            const { home } = result.value;
            expect(result.value.evidence).toBe(
                `the engine's state is held in its home, and /tmp/spwn-next is not under ${home}`,
            );
        },
    );

    test.each(kernels(marked))(
        '%s: the folder of the state is held by its descriptor, and a socket in it read by its identity',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder of state made, held, and a socket name that holds no socket
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                const folder = await held(ground, state);
                const told =
                    typeof folder === 'string'
                        ? [folder]
                        : [
                              await folder.socket('engine.sock'),
                              await folder.at(`${state}/engine.sock`),
                          ];
                if (typeof folder !== 'string') {
                    await folder.close();
                }
                return told;
            });

            // Then - it is held, and no socket is told where there is none
            expect(result.value).toStrictEqual([undefined, undefined]);
        },
    );

    test.each(kernels(marked))(
        '%s: a socket that cannot be bound is refused in the system brick sentence, naming the system number',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a held folder whose socket name a file already holds
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                await ground.write(`${state}/engine.sock`, '');
                const folder = await held(ground, state);
                const told =
                    typeof folder === 'string' ? folder : await folder.listen('engine.sock');
                if (typeof folder !== 'string') {
                    await folder.close();
                }
                return { evidence: told, state };
            });

            // Then - refused, the place and the system's word named
            const { state } = result.value;
            expect(result.value.evidence).toBe(
                `${state}/engine.sock could not be listened on: EADDRINUSE`,
            );
        },
    );

    test.each(kernels(marked))(
        '%s: a file of the held folder is renamed through its descriptor, never over a file at the new name',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a held folder holding a file filled, and another file at a name it is renamed to after
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                await ground.write(`${state}/filling`, 'filled');
                await ground.write(`${state}/standing`, 'mine');
                const folder = await held(ground, state);
                if (typeof folder === 'string') {
                    throw new TypeError(folder);
                }
                await folder.renamed('filling', 'copy');
                const over = await folder
                    .renamed('copy', 'standing')
                    .then(() => 'renamed')
                    .catch(() => 'refused');
                const text = new TextDecoder();
                const names = await folder.names();
                const left = [
                    names.toSorted().join(' '),
                    await folder.stat('filling'),
                    text.decode(await ground.read(`${state}/copy`)),
                    text.decode(await ground.read(`${state}/standing`)),
                ];
                await folder.close();
                return [over, ...left];
            });

            // Then - the file stands at its new name and no longer at its old one; the rename over another is refused
            expect(result.value).toStrictEqual([
                'refused',
                'copy standing',
                undefined,
                'filled',
                'mine',
            ]);
        },
    );
});
