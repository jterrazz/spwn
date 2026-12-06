import type { Held } from '../../../contract/local.ts';
import {
    held as heldBy,
    trusted as trustedBy,
} from '../../../internal/infrastructure/local/held.ts';
import { kernels, open } from '../__setup__/kernels.ts';
import { integration, marked } from '../files.specification.ts';
import { held, homed, trusted } from './__setup__/held.ts';

function folderOf(told: Held | string): Held {
    if (typeof told === 'string') {
        throw new TypeError(told);
    }
    return told;
}

describe('locks', () => {
    test.each(kernels(marked))(
        '%s: a lock whose making the system answers ENOENT a few times, as macOS does to two starts at once, is still taken',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a held folder whose door answers ENOENT to the first three opens that make the lock
                const ground = await open(kernelName, machines);
                const { door } = ground;
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                let refusals = 3;
                const racing = {
                    ...door,
                    openat: async (dir: number, name: string, flags: number, mode: number) => {
                        if (refusals > 0) {
                            refusals -= 1;
                            return { errno: door.constants.ENOENT };
                        }
                        return await door.openat(dir, name, flags, mode);
                    },
                };
                const folder = await heldBy(ground.kernel, racing, state);
                const told = typeof folder === 'string' ? folder : await folder.lock('engine.lock');
                if (typeof told === 'object' && 'release' in told) {
                    await told.release();
                }
                if (typeof folder !== 'string') {
                    await folder.close();
                }
                return [typeof told === 'object' && 'release' in told, refusals];
            });

            // Then - the lock is taken, after the three refusals
            expect(result.value).toStrictEqual([true, 0]);
        },
    );

    test.each(kernels(marked))(
        '%s: a lock file with a second name is not a lock of its own, and is refused',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a held folder whose lock file has another name in the same folder
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                const lock = `${state}/engine.lock`;
                await ground.write(lock, '');
                await ground.link(lock, `${state}/other`);
                const folder = await held(ground, state);
                const told = typeof folder === 'string' ? folder : await folder.lock('engine.lock');
                if (typeof folder !== 'string') {
                    await folder.close();
                }
                return { evidence: told, lock };
            });

            // Then - refused, by what it is
            const { lock } = result.value;
            expect(result.value.evidence).toStrictEqual({
                refused: `refused: ${lock} is not a lock of its own`,
            });
        },
    );

    test.each(kernels(marked))(
        '%s: a lock whose name is swapped while it is taken is refused, and let go',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a held folder whose lock file is moved aside and replaced just before it is locked
                const ground = await open(kernelName, machines);
                const { door } = ground;
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                const lock = `${state}/engine.lock`;
                let swapped = false;
                const swapping = {
                    ...door,
                    flock: async (fd: number, operation: number) => {
                        if (!swapped) {
                            swapped = true;
                            await ground.rename(lock, `${state}/aside`);
                            await ground.write(lock, '');
                        }
                        return await door.flock(fd, operation);
                    },
                };
                const folder = await heldBy(ground.kernel, swapping, state);
                const told = typeof folder === 'string' ? folder : await folder.lock('engine.lock');
                const again = typeof folder === 'string' ? folder : await folder.lock('aside');
                if (typeof folder !== 'string') {
                    await folder.close();
                }
                return { evidence: [told, typeof again === 'object' && 'release' in again], lock };
            });

            // Then - the take is refused by its name, and the file it locked is free again
            const { lock } = result.value;
            expect(result.value.evidence).toStrictEqual([
                { refused: `refused: ${lock} was swapped while it was taken` },
                true,
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: the lock and the socket taken in a held folder are let go by the end of the process, with nothing awaited',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a kernel of its own, a folder held under it, its lock taken and its socket listened on
                const ground = await open(kernelName, machines);
                const own = ground.another();
                const door = await ground.loadDoor(own);
                const { home, state } = await homed(ground);
                await trustedBy(own, state, home);
                const folder = await heldBy(own, door, state);
                const taken =
                    typeof folder === 'string' ? folder : await folder.lock('engine.lock');
                const bound =
                    typeof folder === 'string' ? folder : await folder.listen('engine.sock');

                // When - the process ends, with neither let go by their owner
                let code: number | undefined;
                try {
                    own.self.exit(0);
                } catch (error) {
                    code =
                        error instanceof Error && typeof error.cause === 'number'
                            ? error.cause
                            : undefined;
                }
                const again =
                    typeof folder === 'string' ? folder : await folder.lock('engine.lock');
                const told = [
                    code,
                    [typeof taken, typeof bound].toSorted(),
                    await ground.list(state),
                    typeof again === 'object' && 'release' in again,
                ];
                if (typeof folder !== 'string') {
                    await folder.close();
                }
                return told;
            });

            // Then - the socket's name is gone, and the lock is free to be taken again
            expect(result.value).toStrictEqual([0, ['object', 'object'], ['engine.lock'], true]);
        },
    );

    test.each(kernels(marked))(
        "%s: a lock read shared is taken beside another reader and keeps a writer out, is refused with the writer's mark while one holds it, is none when not there, and a link is refused",
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a held folder with no lock yet, then a writer that takes and marks it, then two readers
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                const folder = await held(ground, state);
                if (typeof folder === 'string') {
                    throw new TypeError(folder);
                }
                const absent = await folder.shared('engine.lock');
                const left = await ground.list(state);
                const writer = await folder.lock('engine.lock');
                if ('release' in writer) {
                    await writer.mark('4242');
                }
                const refused = await folder.shared('engine.lock');
                if ('release' in writer) {
                    await writer.release();
                }
                const first = await folder.shared('engine.lock');
                const second = await folder.shared('engine.lock');
                const kept = await folder.lock('engine.lock');
                for (const reader of [first, second]) {
                    if ('release' in reader) {
                        await reader.release();
                    }
                }
                const free = await folder.lock('engine.lock');
                if ('release' in free) {
                    await free.release();
                }
                await ground.symlink(`${home}/outside`, `${state}/linked`);
                const link = await folder.shared('linked');
                await folder.close();
                return {
                    evidence: [
                        absent,
                        left,
                        refused,
                        'release' in first,
                        'release' in second,
                        kept,
                        'release' in free,
                        link,
                    ],
                    state,
                };
            });

            // Then - none, nothing made; the writer's mark; both readers in, the writer out until they let go; the link refused
            const { state } = result.value;
            expect(result.value.evidence).toStrictEqual([
                { absent: true },
                [],
                { busy: true, holder: '4242' },
                true,
                true,
                { busy: true, holder: '4242' },
                true,
                { refused: `refused: ${state}/linked is a link` },
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a mark written over a longer one left in the lock, a refusal of several hundred bytes, leaves nothing of it behind (PREVIEW-FIX)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a lock that holds a refusal of some 360 bytes, as a refused engine leaves it
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                const left = `{"pid":41,"refused":{"code":"memory.other-shape","when":"${'w'.repeat(300)}"}}\n`;
                await ground.write(`${state}/engine.lock`, left, 0o600);
                const folder = await held(ground, state);
                if (typeof folder === 'string') {
                    throw new TypeError(folder);
                }

                // When - the next engine takes it and marks it with its pid
                const writer = await folder.lock('engine.lock');
                const marking = 'release' in writer ? await writer.mark('4242') : 'not taken';
                if ('release' in writer) {
                    await writer.release();
                }
                await folder.close();
                const read = new TextDecoder().decode(await ground.read(`${state}/engine.lock`));
                return [left.length > 64, marking, read.trim(), read.replaceAll('\n', '').length];
            });

            // Then - the lock reads as the pid alone, every byte of the refusal written over
            expect(result.value).toStrictEqual([true, undefined, '4242', 4]);
        },
    );

    test.each(kernels(marked))(
        "%s: a lock read shared with a second name, another user's, or swapped while it is taken is refused, and the file it took is let go",
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a lock of two names, one another user's, and one replaced just before it is taken
                const ground = await open(kernelName, machines);
                const { door, kernel } = ground;
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                await ground.write(`${state}/named`, '');
                await ground.link(`${state}/named`, `${state}/second`);
                await ground.write(`${state}/owned`, '');
                await ground.write(`${state}/engine.lock`, '');
                const foreign = {
                    ...kernel,
                    boot: {
                        ...kernel.boot,
                        fstat: async (fd: number) => {
                            const told = await kernel.boot.fstat(fd);
                            return 'value' in told && told.value.kind === 'file'
                                ? { value: { ...told.value, uid: told.value.uid + 1 } }
                                : told;
                        },
                    },
                };
                let swapped = false;
                const swapping = {
                    ...door,
                    flock: async (fd: number, operation: number) => {
                        if (!swapped) {
                            swapped = true;
                            await ground.rename(`${state}/engine.lock`, `${state}/aside`);
                            await ground.write(`${state}/engine.lock`, '');
                        }
                        return await door.flock(fd, operation);
                    },
                };
                const plain = folderOf(await held(ground, state));
                const owner = folderOf(await heldBy(foreign, door, state));
                const moving = folderOf(await heldBy(kernel, swapping, state));
                const named = await plain.shared('named');
                const owned = await owner.shared('owned');
                const taken = await moving.shared('engine.lock');
                const aside = await plain.lock('aside');
                if ('release' in aside) {
                    await aside.release();
                }
                for (const folder of [plain, owner, moving]) {
                    await folder.close();
                }
                return { evidence: [named, owned, taken, 'release' in aside], state };
            });

            // Then - each refused by what it is, and the file the swapped take locked is free to a writer
            const { state } = result.value;
            expect(result.value.evidence).toStrictEqual([
                { refused: `refused: ${state}/named is not a lock of its own` },
                { refused: `refused: ${state}/owned is not a lock of its own` },
                { refused: `refused: ${state}/engine.lock was swapped while it was taken` },
                true,
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a folder of state open to others, or a link, is not held',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder of state the group may read, and one that is a link to a folder of its own
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                await ground.chmod(state, 0o750);
                const opened = await held(ground, state);
                await ground.chmod(state, 0o700);
                const linked = `${home}/linked`;
                await ground.symlink(state, linked);
                const link = await held(ground, linked);
                return { evidence: [opened, link], state, linked };
            });

            // Then - each is refused, by what it is
            const { state, linked } = result.value;
            expect(result.value.evidence).toStrictEqual([
                `refused: the engine works in a folder of its user's alone, at mode 0700, and ${state} is open to others, mode 0750`,
                `refused: the engine works in a folder of its user's alone, at mode 0700, and ${linked} is a link, or no folder`,
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: a file of the held folder is made at 0600 through its descriptor, read again with no link followed, and a link at its name is never followed',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a held folder, a file made in it, and a link at another name that leads out of it
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                await ground.symlink(`${home}/outside`, `${state}/linked`);
                const folder = await held(ground, state);
                if (typeof folder === 'string') {
                    throw new TypeError(folder);
                }
                const made = await folder.made('memory.db');
                const read = await folder.stat('memory.db');
                const linked = await folder.made('linked');
                const missing = await folder.stat('none');
                const left = [folder.path, await ground.stat(`${home}/outside`)];
                await folder.close();
                return {
                    evidence: [
                        typeof made === 'string'
                            ? made
                            : [made.kind, made.mode % 0o1000, made.uid, made.nlink],
                        read?.ino === (typeof made === 'string' ? undefined : made.ino),
                        linked,
                        missing,
                        ...left,
                    ],
                    ground,
                    state,
                };
            });

            // Then - a regular file of its user's alone, the same read again, the link refused, nothing made outside
            const { ground, state } = result.value;
            expect(result.value.evidence).toStrictEqual([
                ['file', 0o600, ground.user, 1],
                true,
                'link',
                undefined,
                state,
                undefined,
            ]);
        },
    );

    test.each(kernels(marked))(
        '%s: the held folder is here while its path leads to it, and no longer once another folder stands at its path',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a held folder, then moved aside and a folder of the same mode made at its path
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                const folder = await held(ground, state);
                if (typeof folder === 'string') {
                    throw new TypeError(folder);
                }
                const before = await folder.here();
                await ground.rename(state, `${home}/.local/state/aside`);
                await ground.mkdir(state, 0o700);
                const after = await folder.here();
                await folder.close();
                return [before, after];
            });

            // Then - here, then no longer
            expect(result.value).toStrictEqual([true, false]);
        },
    );
});
