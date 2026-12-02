import {
    chmodSync,
    linkSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    realpathSync,
    renameSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { held as heldBy, judged, made as madeBy, trusted as trustedBy } from '../held.ts';
import { realKernel } from '../kernel.ts';
import { kernelDoor } from './__setup__/door.ts';
import { endedWith, ending } from './__setup__/ending.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const kernel = realKernel(ending);
const { door, state: doorState } = await kernelDoor(kernel, temporaryFolder);
const trusted = async (state: string, home: string): ReturnType<typeof trustedBy> =>
    await trustedBy(kernel, state, home);
const held = async (state: string): ReturnType<typeof heldBy> => await heldBy(kernel, door, state);
const made = async (path: string): ReturnType<typeof madeBy> => await madeBy(kernel, path);
const user = process.getuid?.() ?? -1;
const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        chmodSync(home, 0o700);
        rmSync(home, { force: true, recursive: true });
    }
    rmSync(doorState, { force: true, recursive: true });
});

// value: a home of the test's own under `/tmp` resolved, its user's alone, which the test removes when it ends.
function homed(): { readonly home: string; readonly state: string } {
    const home = realpathSync(mkdtempSync('/tmp/held-'));
    chmodSync(home, 0o700);
    homes.push(home);
    return { home, state: join(home, '.local', 'state', 'spwn-next') };
}

function modeOf(path: string): string {
    return (lstatSync(path).mode % 0o1000).toString(8);
}

describe('held', () => {
    test('the folder of the state is made closed to others, under a home whose folders are its user alone', async () => {
        // Given - a home with no folder of state yet
        const { home, state } = homed();
        const refused = await trusted(state, home);

        // Then - nothing refuses it, and each folder made on the way is its user's alone
        expect([
            refused,
            modeOf(join(home, '.local')),
            modeOf(join(home, '.local', 'state')),
            modeOf(state),
            lstatSync(state).uid,
        ]).toStrictEqual([undefined, '700', '700', '700', user]);
    });

    test('a folder above the state that others may write refuses the start, and nothing is made below it', async () => {
        // Given - a home whose `.local` the group may write
        const { home, state } = homed();
        mkdirSync(join(home, '.local'), { mode: 0o700 });
        chmodSync(join(home, '.local'), 0o770);
        const refused = await trusted(state, home);

        // Then - the start is refused by that folder, named, and no folder of state is made
        expect([
            refused,
            lstatSync(join(home, '.local', 'state'), { throwIfNoEntry: false }),
        ]).toStrictEqual([
            `refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${join(home, '.local')} may be written by others, mode 0770`,
            undefined,
        ]);
    });

    test('a home that others may write refuses the start', async () => {
        // Given - a home every user may write
        const { home, state } = homed();
        chmodSync(home, 0o777);
        const refused = await trusted(state, home);

        // Then - the home itself is named
        expect(refused).toBe(
            `refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${home} may be written by others, mode 0777`,
        );
    });

    test('a folder above the state that is a link refuses the start', async () => {
        // Given - a home whose `.local` is a link to a folder elsewhere
        const { home, state } = homed();
        const elsewhere = join(home, 'elsewhere');
        mkdirSync(elsewhere, { mode: 0o700 });
        symlinkSync(elsewhere, join(home, '.local'));
        const refused = await trusted(state, home);

        // Then - the link is named, and nothing is made where it leads
        expect([
            refused,
            lstatSync(join(elsewhere, 'state'), { throwIfNoEntry: false }),
        ]).toStrictEqual([
            `refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${join(home, '.local')} is a link`,
            undefined,
        ]);
    });

    test('a folder on the way that a start beside has just made is read and judged, never refused for being there', async () => {
        // Given - a folder another start made between this one's read and make, and a folder whose parent is gone
        const { home } = homed();
        const beside = join(home, '.local');
        mkdirSync(beside, { mode: 0o700 });
        const told = await made(beside);
        const orphan = await made(join(home, 'gone', 'state'));

        // Then - the folder made beside is read as a folder of this user's, and a make that cannot be is still said
        expect([typeof told === 'string' ? told : [told.kind, told.uid], orphan]).toStrictEqual([
            ['folder', user],
            `refused: ${join(home, 'gone', 'state')} could not be made: ENOENT`,
        ]);
    });

    test("a folder on the way owned by another user refuses the start, and root's is accepted", async () => {
        // Given - one folder of this user's, read as owned by user 4242, then as owned by root
        const { home } = homed();
        const stat = await made(home);
        const as = (uid: number): string | undefined =>
            typeof stat === 'string' ? stat : judged(user, home, { ...stat, uid });

        // Then - another user's folder is refused by its owner, named; root's is judged like the user's own
        expect([as(4242), as(0)]).toStrictEqual([
            `refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${home} is owned by user 4242`,
            undefined,
        ]);
    });

    test('a folder of state that is not under its home refuses the start', async () => {
        // Given - a state folder placed beside the home, not in it
        const { home } = homed();
        const refused = await trusted('/tmp/spwn-next', home);

        // Then - it is refused as no folder of that home
        expect(refused).toBe(
            `refused: the engine's state is held in its home, and /tmp/spwn-next is not under ${home}`,
        );
    });

    test('the folder of the state is held by its descriptor, and a socket in it read by its identity', async () => {
        // Given - a folder of state made, held, and a socket name that holds no socket
        const { home, state } = homed();
        await trusted(state, home);
        const folder = await held(state);
        const told =
            typeof folder === 'string'
                ? [folder]
                : [await folder.socket('engine.sock'), await folder.at(join(state, 'engine.sock'))];
        if (typeof folder !== 'string') {
            await folder.close();
        }

        // Then - it is held, and no socket is told where there is none
        expect(told).toStrictEqual([undefined, undefined]);
    });

    test('a socket that cannot be bound is refused in the system brick sentence, naming the system number', async () => {
        // Given - a held folder whose socket name a file already holds
        const { home, state } = homed();
        await trusted(state, home);
        writeFileSync(join(state, 'engine.sock'), '', { mode: 0o600 });
        const folder = await held(state);
        const told = typeof folder === 'string' ? folder : await folder.listen('engine.sock');
        if (typeof folder !== 'string') {
            await folder.close();
        }

        // Then - refused, the place and the system's word named
        expect(told).toBe(`refused: ${state}/engine.sock could not be listened on: EADDRINUSE`);
    });

    test('a lock whose making the system answers ENOENT a few times, as macOS does to two starts at once, is still taken', async () => {
        // Given - a held folder whose door answers ENOENT to the first three opens that make the lock
        const { home, state } = homed();
        await trusted(state, home);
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
        const folder = await heldBy(kernel, racing, state);
        const told = typeof folder === 'string' ? folder : await folder.lock('engine.lock');
        if (typeof told === 'object' && 'release' in told) {
            await told.release();
        }
        if (typeof folder !== 'string') {
            await folder.close();
        }

        // Then - the lock is taken, after the three refusals
        expect([typeof told === 'object' && 'release' in told, refusals]).toStrictEqual([true, 0]);
    });

    test('a lock file with a second name is not a lock of its own, and is refused', async () => {
        // Given - a held folder whose lock file has another name in the same folder
        const { home, state } = homed();
        await trusted(state, home);
        const lock = join(state, 'engine.lock');
        writeFileSync(lock, '', { mode: 0o600 });
        linkSync(lock, join(state, 'other'));
        const folder = await held(state);
        const told = typeof folder === 'string' ? folder : await folder.lock('engine.lock');
        if (typeof folder !== 'string') {
            await folder.close();
        }

        // Then - refused, by what it is
        expect(told).toStrictEqual({ refused: `refused: ${lock} is not a lock of its own` });
    });

    test('a lock whose name is swapped while it is taken is refused, and let go', async () => {
        // Given - a held folder whose lock file is moved aside and replaced just before it is locked
        const { home, state } = homed();
        await trusted(state, home);
        const lock = join(state, 'engine.lock');
        let swapped = false;
        const swapping = {
            ...door,
            flock: async (fd: number, operation: number) => {
                if (!swapped) {
                    swapped = true;
                    renameSync(lock, join(state, 'aside'));
                    writeFileSync(lock, '', { mode: 0o600 });
                }
                return await door.flock(fd, operation);
            },
        };
        const folder = await heldBy(kernel, swapping, state);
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
    });

    test('the lock and the socket taken in a held folder are let go by the end of the process, with nothing awaited', async () => {
        // Given - a kernel of its own, a folder held under it, its lock taken and its socket listened on
        const own = realKernel(ending);
        const opened = await kernelDoor(own, temporaryFolder);
        const { home, state } = homed();
        homes.push(opened.state);
        await trustedBy(own, state, home);
        const folder = await heldBy(own, opened.door, state);
        const taken = typeof folder === 'string' ? folder : await folder.lock('engine.lock');
        const bound = typeof folder === 'string' ? folder : await folder.listen('engine.sock');

        // When - the process ends, with neither let go by their owner
        let code: number | undefined;
        try {
            own.self.exit(0);
        } catch (error) {
            code = endedWith(error);
        }

        // Then - the socket's name is gone, and the lock is free to be taken again
        const again = typeof folder === 'string' ? folder : await folder.lock('engine.lock');
        expect([
            code,
            [typeof taken, typeof bound].toSorted(),
            readdirSync(state),
            typeof again === 'object' && 'release' in again,
        ]).toStrictEqual([0, ['object', 'object'], ['engine.lock'], true]);
        if (typeof folder !== 'string') {
            await folder.close();
        }
    });

    test('a folder of state open to others, or a link, is not held', async () => {
        // Given - a folder of state the group may read, and one that is a link to a folder of its own
        const { home, state } = homed();
        await trusted(state, home);
        chmodSync(state, 0o750);
        const open = await held(state);
        chmodSync(state, 0o700);
        const linked = join(home, 'linked');
        symlinkSync(state, linked);
        const link = await held(linked);

        // Then - each is refused, by what it is
        expect([open, link]).toStrictEqual([
            `refused: the engine works in a folder of its user's alone, at mode 0700, and ${state} is open to others, mode 0750`,
            `refused: the engine works in a folder of its user's alone, at mode 0700, and ${linked} is a link, or no folder`,
        ]);
    });
});
