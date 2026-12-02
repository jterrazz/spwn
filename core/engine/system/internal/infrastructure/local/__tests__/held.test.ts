import { held as heldBy, judged, made as madeBy, trusted as trustedBy } from '../held.ts';
import type { Ground } from './__setup__/kernels.ts';
import { kernels, settled } from './__setup__/kernels.ts';

const trusted = async (ground: Ground, state: string, home: string): ReturnType<typeof trustedBy> =>
    await trustedBy(ground.kernel, state, home);
const held = async (ground: Ground, state: string): ReturnType<typeof heldBy> =>
    await heldBy(ground.kernel, ground.door, state);

// value: a home of the test's own, its user's alone, and the folder of the state it names under it.
async function homed(ground: Ground): Promise<{ readonly home: string; readonly state: string }> {
    const home = await ground.folder('held-');
    return { home, state: `${home}/.local/state/spwn-next` };
}

async function modeOf(ground: Ground, path: string): Promise<string | undefined> {
    const mode = await ground.mode(path);
    return mode?.toString(8);
}

describe('held', () => {
    afterEach(settled);

    test.each(kernels())(
        '%s: the folder of the state is made closed to others, under a home whose folders are its user alone',
        async (_name, open) => {
            // Given - a home with no folder of state yet
            const ground = await open();
            const { home, state } = await homed(ground);
            const refused = await trusted(ground, state, home);

            // Then - nothing refuses it, and each folder made on the way is its user's alone
            expect([
                refused,
                await modeOf(ground, `${home}/.local`),
                await modeOf(ground, `${home}/.local/state`),
                await modeOf(ground, state),
                await ground.uid(state),
            ]).toStrictEqual([undefined, '700', '700', '700', ground.user]);
        },
    );

    test.each(kernels())(
        '%s: a folder above the state that others may write refuses the start, and nothing is made below it',
        async (_name, open) => {
            // Given - a home whose `.local` the group may write
            const ground = await open();
            const { home, state } = await homed(ground);
            await ground.mkdir(`${home}/.local`, 0o700);
            await ground.chmod(`${home}/.local`, 0o770);
            const refused = await trusted(ground, state, home);

            // Then - the start is refused by that folder, named, and no folder of state is made
            expect([refused, await ground.stat(`${home}/.local/state`)]).toStrictEqual([
                `refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${home}/.local may be written by others, mode 0770`,
                undefined,
            ]);
        },
    );

    test.each(kernels())(
        '%s: a home that others may write refuses the start',
        async (_name, open) => {
            // Given - a home every user may write
            const ground = await open();
            const { home, state } = await homed(ground);
            await ground.chmod(home, 0o777);
            const refused = await trusted(ground, state, home);

            // Then - the home itself is named
            expect(refused).toBe(
                `refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${home} may be written by others, mode 0777`,
            );
        },
    );

    test.each(kernels())(
        '%s: a folder above the state that is a link refuses the start',
        async (_name, open) => {
            // Given - a home whose `.local` is a link to a folder elsewhere
            const ground = await open();
            const { home, state } = await homed(ground);
            const elsewhere = `${home}/elsewhere`;
            await ground.mkdir(elsewhere, 0o700);
            await ground.symlink(elsewhere, `${home}/.local`);
            const refused = await trusted(ground, state, home);

            // Then - the link is named, and nothing is made where it leads
            expect([refused, await ground.stat(`${elsewhere}/state`)]).toStrictEqual([
                `refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${home}/.local is a link`,
                undefined,
            ]);
        },
    );

    test.each(kernels())(
        '%s: a folder on the way that a start beside has just made is read and judged, never refused for being there',
        async (_name, open) => {
            // Given - a folder another start made between this one's read and make, and a folder whose parent is gone
            const ground = await open();
            const { home } = await homed(ground);
            await ground.mkdir(`${home}/.local`, 0o700);
            const told = await madeBy(ground.kernel, `${home}/.local`);
            const orphan = await madeBy(ground.kernel, `${home}/gone/state`);

            // Then - the folder made beside is read as a folder of this user's, and a make that cannot be is still said
            expect([typeof told === 'string' ? told : [told.kind, told.uid], orphan]).toStrictEqual(
                [['folder', ground.user], `refused: ${home}/gone/state could not be made: ENOENT`],
            );
        },
    );

    test.each(kernels())(
        "%s: a folder on the way owned by another user refuses the start, and root's is accepted",
        async (_name, open) => {
            // Given - one folder of this user's, read as owned by user 4242, then as owned by root
            const ground = await open();
            const { home } = await homed(ground);
            const stat = await madeBy(ground.kernel, home);
            const as = (uid: number): string | undefined =>
                typeof stat === 'string' ? stat : judged(ground.user, home, { ...stat, uid });

            // Then - another user's folder is refused by its owner, named; root's is judged like the user's own
            expect([as(4242), as(0)]).toStrictEqual([
                `refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${home} is owned by user 4242`,
                undefined,
            ]);
        },
    );

    test.each(kernels())(
        '%s: a folder of state that is not under its home refuses the start',
        async (_name, open) => {
            // Given - a state folder placed beside the home, not in it
            const ground = await open();
            const { home } = await homed(ground);
            const refused = await trusted(ground, '/tmp/spwn-next', home);

            // Then - it is refused as no folder of that home
            expect(refused).toBe(
                `refused: the engine's state is held in its home, and /tmp/spwn-next is not under ${home}`,
            );
        },
    );

    test.each(kernels())(
        '%s: the folder of the state is held by its descriptor, and a socket in it read by its identity',
        async (_name, open) => {
            // Given - a folder of state made, held, and a socket name that holds no socket
            const ground = await open();
            const { home, state } = await homed(ground);
            await trusted(ground, state, home);
            const folder = await held(ground, state);
            const told =
                typeof folder === 'string'
                    ? [folder]
                    : [await folder.socket('engine.sock'), await folder.at(`${state}/engine.sock`)];
            if (typeof folder !== 'string') {
                await folder.close();
            }

            // Then - it is held, and no socket is told where there is none
            expect(told).toStrictEqual([undefined, undefined]);
        },
    );

    test.each(kernels())(
        '%s: a socket that cannot be bound is refused in the system brick sentence, naming the system number',
        async (_name, open) => {
            // Given - a held folder whose socket name a file already holds
            const ground = await open();
            const { home, state } = await homed(ground);
            await trusted(ground, state, home);
            await ground.write(`${state}/engine.sock`, '');
            const folder = await held(ground, state);
            const told = typeof folder === 'string' ? folder : await folder.listen('engine.sock');
            if (typeof folder !== 'string') {
                await folder.close();
            }

            // Then - refused, the place and the system's word named
            expect(told).toBe(`refused: ${state}/engine.sock could not be listened on: EADDRINUSE`);
        },
    );

    test.each(kernels())(
        '%s: a lock whose making the system answers ENOENT a few times, as macOS does to two starts at once, is still taken',
        async (_name, open) => {
            // Given - a held folder whose door answers ENOENT to the first three opens that make the lock
            const ground = await open();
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

            // Then - the lock is taken, after the three refusals
            expect([typeof told === 'object' && 'release' in told, refusals]).toStrictEqual([
                true,
                0,
            ]);
        },
    );

    test.each(kernels())(
        '%s: a lock file with a second name is not a lock of its own, and is refused',
        async (_name, open) => {
            // Given - a held folder whose lock file has another name in the same folder
            const ground = await open();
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

            // Then - refused, by what it is
            expect(told).toStrictEqual({ refused: `refused: ${lock} is not a lock of its own` });
        },
    );

    test.each(kernels())(
        '%s: a lock whose name is swapped while it is taken is refused, and let go',
        async (_name, open) => {
            // Given - a held folder whose lock file is moved aside and replaced just before it is locked
            const ground = await open();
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

            // Then - the take is refused by its name, and the file it locked is free again
            expect([told, typeof again === 'object' && 'release' in again]).toStrictEqual([
                { refused: `refused: ${lock} was swapped while it was taken` },
                true,
            ]);
        },
    );

    test.each(kernels())(
        '%s: the lock and the socket taken in a held folder are let go by the end of the process, with nothing awaited',
        async (_name, open) => {
            // Given - a kernel of its own, a folder held under it, its lock taken and its socket listened on
            const ground = await open();
            const own = ground.another();
            const door = await ground.loadDoor(own);
            const { home, state } = await homed(ground);
            await trustedBy(own, state, home);
            const folder = await heldBy(own, door, state);
            const taken = typeof folder === 'string' ? folder : await folder.lock('engine.lock');
            const bound = typeof folder === 'string' ? folder : await folder.listen('engine.sock');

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

            // Then - the socket's name is gone, and the lock is free to be taken again
            const again = typeof folder === 'string' ? folder : await folder.lock('engine.lock');
            expect([
                code,
                [typeof taken, typeof bound].toSorted(),
                await ground.list(state),
                typeof again === 'object' && 'release' in again,
            ]).toStrictEqual([0, ['object', 'object'], ['engine.lock'], true]);
            if (typeof folder !== 'string') {
                await folder.close();
            }
        },
    );

    test.each(kernels())(
        '%s: a folder of state open to others, or a link, is not held',
        async (_name, open) => {
            // Given - a folder of state the group may read, and one that is a link to a folder of its own
            const ground = await open();
            const { home, state } = await homed(ground);
            await trusted(ground, state, home);
            await ground.chmod(state, 0o750);
            const opened = await held(ground, state);
            await ground.chmod(state, 0o700);
            const linked = `${home}/linked`;
            await ground.symlink(state, linked);
            const link = await held(ground, linked);

            // Then - each is refused, by what it is
            expect([opened, link]).toStrictEqual([
                `refused: the engine works in a folder of its user's alone, at mode 0700, and ${state} is open to others, mode 0750`,
                `refused: the engine works in a folder of its user's alone, at mode 0700, and ${linked} is a link, or no folder`,
            ]);
        },
    );

    test.each(kernels())(
        '%s: a file of the held folder is made at 0600 through its descriptor, read again with no link followed, and a link at its name is never followed',
        async (_name, open) => {
            // Given - a held folder, a file made in it, and a link at another name that leads out of it
            const ground = await open();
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

            // Then - a regular file of its user's alone, the same read again, the link refused, nothing made outside
            expect([
                typeof made === 'string'
                    ? made
                    : [made.kind, made.mode % 0o1000, made.uid, made.nlink],
                read?.ino === (typeof made === 'string' ? undefined : made.ino),
                linked,
                missing,
                ...left,
            ]).toStrictEqual([
                ['file', 0o600, ground.user, 1],
                true,
                'link',
                undefined,
                state,
                undefined,
            ]);
        },
    );

    test.each(kernels())(
        '%s: the held folder is here while its path leads to it, and no longer once another folder stands at its path',
        async (_name, open) => {
            // Given - a held folder, then moved aside and a folder of the same mode made at its path
            const ground = await open();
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

            // Then - here, then no longer
            expect([before, after]).toStrictEqual([true, false]);
        },
    );
});
