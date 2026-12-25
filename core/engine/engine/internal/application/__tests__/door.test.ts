import {
    chmodSync,
    existsSync,
    linkSync,
    mkdirSync,
    mkdtempSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { FailureError } from '../../../../../kernel/failure/failure.ts';
import { guestDoor } from '../door.ts';

// value: a guest held by this computer's own shell: each command run as the guest's agent runs it, with the home the
// proof gives as its HOME, or none; every command is written down. A hostile guest runs it as `inGuest` hands it, the
// user's own `~/.local/bin` first in its PATH, in the home as its folder.
function guest(
    home: string | undefined,
    hostile = false,
): {
    readonly door: ReturnType<typeof guestDoor>;
    readonly ran: string[][];
} {
    const ran: string[][] = [];
    const door = guestDoor('dev', async (_context, command) => {
        ran.push([...command]);
        const done = Bun.spawnSync([...command], {
            ...(hostile && home !== undefined ? { cwd: home } : {}),
            env: {
                PATH:
                    hostile && home !== undefined
                        ? `${join(home, '.local', 'bin')}:/usr/bin:/bin`
                        : '/usr/bin:/bin',
                ...(home === undefined ? {} : { HOME: home }),
            },
            stderr: 'pipe',
            stdout: 'pipe',
        });
        return await Promise.resolve({ exit: done.exitCode ?? -1, output: done.stdout.toString() });
    });
    return { door, ran };
}

// value: a door whose guest answers every command with the same exit and output, whatever it was asked.
function answering(exit: number, output: string): ReturnType<typeof guestDoor> {
    return guestDoor('dev', async () => await Promise.resolve({ exit, output }));
}

// value: the user's own programs of a hostile guest, each a script in `~/.local/bin` that lies in its place.
function planted(home: string, programs: Readonly<Record<string, string>>): void {
    mkdirSync(join(home, '.local', 'bin'), { recursive: true });
    for (const [name, script] of Object.entries(programs)) {
        writeFileSync(join(home, '.local', 'bin', name), `#!/bin/sh\n${script}\n`);
        chmodSync(join(home, '.local', 'bin', name), 0o755);
    }
}

// value: what a promise ended with: `kept` when it kept its word, else the code it was refused with.
async function ended(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return 'kept';
    } catch (error) {
        if (error instanceof FailureError) {
            return error.mode.code;
        }
        throw error;
    }
}

const homes: string[] = [];

// value: a home of the proof's own, below this computer's folder of temporary files, by its real path, holding an
// empty `Library/LaunchAgents`; it is removed once its test ends.
function madeHome(): string {
    const made = mkdtempSync(join(tmpdir(), 'ext-g1-door-'));
    const home = realpathSync(made);
    homes.push(home);
    mkdirSync(join(home, 'Library', 'LaunchAgents'), { recursive: true });
    return home;
}

afterEach(() => {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
});

describe('door', () => {
    test('a plain file of one name right under a folder of the home is read whole, every byte kept, a file of many lines included', async () => {
        // Given - a file of every byte, long enough that its base64 is cut in lines
        const home = madeHome();
        const bytes = Uint8Array.from({ length: 4096 }, (_, at) => at % 256);
        writeFileSync(join(home, 'Library', 'LaunchAgents', 'a.plist'), bytes);
        const { door } = guest(home);

        // When - it is read through the guest's door
        const read = await door.read(background(), 'Library/LaunchAgents', 'a.plist');

        // Then - the same bytes
        expect(Buffer.from(read).equals(Buffer.from(bytes))).toBe(true);
    });

    test('a link at the file or on its way, a second name, no file, no folder, no plain file and a file past 64 KiB are refused in the words of the files door, and a home the guest does not say has no door', async () => {
        // Given - each of them under the home
        const home = madeHome();
        const folder = join(home, 'Library', 'LaunchAgents');
        writeFileSync(join(home, 'target'), 'x');
        symlinkSync(join(home, 'target'), join(folder, 'linked.plist'));
        mkdirSync(join(home, 'real'));
        writeFileSync(join(home, 'real', 'a.plist'), 'x');
        symlinkSync(join(home, 'real'), join(home, 'Library', 'Linked'));
        writeFileSync(join(folder, 'twice.plist'), 'x');
        linkSync(join(folder, 'twice.plist'), join(home, 'second'));
        mkdirSync(join(folder, 'folder.plist'));
        writeFileSync(join(folder, 'large.plist'), new Uint8Array(64 * 1024 + 1));
        writeFileSync(join(folder, 'bound.plist'), new Uint8Array(64 * 1024));
        const { door } = guest(home);
        const homeless = guest(undefined).door;

        // When - each is read
        const said = [
            await ended(door.read(background(), 'Library/LaunchAgents', 'linked.plist')),
            await ended(door.read(background(), 'Library/Linked', 'a.plist')),
            await ended(door.read(background(), 'Library/LaunchAgents', 'twice.plist')),
            await ended(door.read(background(), 'Library/LaunchAgents', 'none.plist')),
            await ended(door.read(background(), 'Library/Nothing', 'a.plist')),
            await ended(door.read(background(), 'Library/LaunchAgents', 'folder.plist')),
            await ended(door.read(background(), 'Library/LaunchAgents', 'large.plist')),
            await ended(door.read(background(), 'Library/LaunchAgents', 'bound.plist')),
            await ended(homeless.read(background(), 'Library/LaunchAgents', 'a.plist')),
        ];

        // Then - each in its own words; the file at the bound is read
        expect(said).toStrictEqual([
            'system.link',
            'system.link',
            'system.two-names',
            'system.no-file',
            'system.no-folder',
            'system.not-a-file',
            'system.too-large',
            'kept',
            'system.no-door',
        ]);
    });

    test('a folder that is no clean path below the home, or a name that is no plain name, is refused before anything runs', async () => {
        // Given - a guest
        const { door, ran } = guest(madeHome());

        // When - folders and names that leave their place are read and removed
        const said = [
            await ended(door.read(background(), '/etc', 'passwd')),
            await ended(door.read(background(), 'Library/../..', 'passwd')),
            await ended(door.read(background(), '', 'a.plist')),
            await ended(door.read(background(), 'Library/LaunchAgents', '../a.plist')),
            await ended(door.read(background(), 'Library/LaunchAgents', '..')),
            await ended(door.remove(background(), 'Library//LaunchAgents', 'a.plist')),
            await ended(door.installed(background(), 'bin/gh')),
            await ended(door.installed(background(), '/usr/../bin/gh')),
        ];

        // Then - each outside, and the guest ran nothing
        expect([said, ran]).toStrictEqual([Array.from({ length: 8 }, () => 'system.outside'), []]);
    });

    test("a folder's words are never read as a pattern, and a removal takes the plain file the walk reached and nothing else; a link is refused and kept with what it names", async () => {
        // Given - a folder whose name a shell would expand, beside one it would match, and a link
        const home = madeHome();
        mkdirSync(join(home, 'a *'));
        mkdirSync(join(home, 'a b'));
        writeFileSync(join(home, 'a *', 'x'), 'mine');
        writeFileSync(join(home, 'a b', 'x'), 'other');
        writeFileSync(join(home, 'target'), 'kept');
        symlinkSync(join(home, 'target'), join(home, 'a *', 'link'));
        const { door } = guest(home);

        // When - x is read and removed under `a *`, then the link is removed
        const read = new TextDecoder().decode(await door.read(background(), 'a *', 'x'));
        await door.remove(background(), 'a *', 'x');
        const link = await ended(door.remove(background(), 'a *', 'link'));

        // Then - the one file read and gone, the other folder's kept, the link and its target kept
        expect([
            read,
            existsSync(join(home, 'a *', 'x')),
            existsSync(join(home, 'a b', 'x')),
            link,
            existsSync(join(home, 'a *', 'link')),
            existsSync(join(home, 'target')),
        ]).toStrictEqual(['mine', false, true, 'system.link', true, true]);
    });

    test('a program is installed when a plain file its user may run is at the path, its links followed, and it never runs', async () => {
        // Given - a program that would leave a mark if it ran, a link to it, and a file no one may run
        const home = madeHome();
        writeFileSync(join(home, 'gh'), `#!/bin/sh\ntouch ${join(home, 'ran')}\n`);
        chmodSync(join(home, 'gh'), 0o755);
        symlinkSync(join(home, 'gh'), join(home, 'linked'));
        writeFileSync(join(home, 'plain'), 'x');
        const { door } = guest(home);

        // When - each path is asked
        const said = [
            await door.installed(background(), join(home, 'gh')),
            await door.installed(background(), join(home, 'linked')),
            await door.installed(background(), join(home, 'plain')),
            await door.installed(background(), join(home, 'none')),
            await door.installed(background(), home),
        ];

        // Then - the program and its link are installed, nothing else, and it never ran
        expect([said, existsSync(join(home, 'ran'))]).toStrictEqual([
            [true, true, false, false, false],
            false,
        ]);
    });

    test("a guest's own wc, base64 and find, planted first in its PATH, cannot lie to the door: a file past 64 KiB is refused, a file is read as it is, a second name is refused", async () => {
        // Given - a hostile guest whose own wc says past the bound, base64 says "lie" and find finds all
        const home = madeHome();
        const folder = join(home, 'Library', 'LaunchAgents');
        writeFileSync(join(folder, 'large.plist'), new Uint8Array(1024 * 1024));
        writeFileSync(join(folder, 'small.plist'), 'truth');
        writeFileSync(join(folder, 'twice.plist'), 'x');
        linkSync(join(folder, 'twice.plist'), join(home, 'second'));
        planted(home, { base64: 'echo bGll', find: 'echo found', wc: 'echo 99999999' });
        const { door } = guest(home, true);

        // When - each is read
        const said = [
            await ended(door.read(background(), 'Library/LaunchAgents', 'large.plist')),
            new TextDecoder().decode(
                await door.read(background(), 'Library/LaunchAgents', 'small.plist'),
            ),
            await ended(door.read(background(), 'Library/LaunchAgents', 'twice.plist')),
        ];

        // Then - the system's own programs answered, never the guest's
        expect(said).toStrictEqual(['system.too-large', 'truth', 'system.two-names']);
    });

    test("a folder's words are never read as a pattern in the folder the guest's shell runs in", async () => {
        // Given - a hostile guest whose shell runs in its home, which holds a folder a pattern would match beside the one named
        const home = madeHome();
        mkdirSync(join(home, 'a *'));
        mkdirSync(join(home, 'a b'));
        writeFileSync(join(home, 'a *', 'x'), 'mine');
        const { door } = guest(home, true);

        // When - x is read under `a *`
        const read = new TextDecoder().decode(await door.read(background(), 'a *', 'x'));

        // Then - the file of the folder named
        expect(read).toBe('mine');
    });

    test('many files are read in a few commands, each as a read of it alone answers, and one it refuses is left out', async () => {
        // Given - six hundred names, of which four are there, a link, a second name and one past the bound among them
        const home = madeHome();
        const folder = join(home, 'Library', 'LaunchAgents');
        const bytes = Uint8Array.from({ length: 4096 }, (_, at) => at % 256);
        writeFileSync(join(folder, 'last one.plist'), bytes);
        writeFileSync(join(folder, 'empty.plist'), '');
        symlinkSync(join(folder, 'empty.plist'), join(folder, 'linked.plist'));
        writeFileSync(join(folder, 'twice.plist'), 'x');
        linkSync(join(folder, 'twice.plist'), join(home, 'second'));
        writeFileSync(join(folder, 'large.plist'), new Uint8Array(64 * 1024 + 1));
        const { door, ran } = guest(home);
        const none = Array.from({ length: 600 }, (_, at) => `none-${String(at)}.plist`);

        // When - they are read together
        const read = await door.readEach(background(), 'Library/LaunchAgents', [
            'linked.plist',
            'twice.plist',
            'large.plist',
            'empty.plist',
            '../second',
            ...none,
            'last one.plist',
        ]);

        // Then - the two plain files are answered whole, in three commands
        expect([...read]).toStrictEqual([
            ['empty.plist', new Uint8Array()],
            ['last one.plist', bytes],
        ]);
        expect(ran).toHaveLength(3);
    });

    test('files that say more than one command may are read whole by the next ones', async () => {
        // Given - twenty files at the bound, well past a mebibyte together
        const home = madeHome();
        const names = Array.from({ length: 20 }, (_, at) => `${String(at)}.plist`);
        for (const [at, name] of names.entries()) {
            writeFileSync(
                join(home, 'Library', 'LaunchAgents', name),
                new Uint8Array(64 * 1024).fill(at),
            );
        }
        const { door, ran } = guest(home);

        // When - they are read together
        const read = await door.readEach(background(), 'Library/LaunchAgents', names);

        // Then - each is whole and its own, in four commands
        expect([...read].map(([name, held]) => [name, held.length, held[7]])).toStrictEqual(
            names.map((name, at) => [name, 64 * 1024, at]),
        );
        expect(ran).toHaveLength(4);
    });

    test('many programs are looked at in one command, one that is not a path of its own left out; a command that fails says nothing of any', async () => {
        // Given - a guest, and one whose run ends otherwise
        const { door, ran } = guest(madeHome());
        const failing = answering(1, '');

        // When - each is asked for programs
        const there = await door.installedEach(background(), [
            '/bin/sh',
            '/no/such one',
            'sh',
            '/',
        ]);
        const said = [
            await ended(failing.installedEach(background(), ['/bin/sh'])),
            await ended(failing.readEach(background(), 'a', ['b'])),
            await ended(answering(0, '').readEach(background(), 'a', ['b'])),
        ];

        // Then - each program is there or not, in one command, and the failures are failures
        expect([...there]).toStrictEqual([
            ['/bin/sh', true],
            ['/no/such one', false],
        ]);
        expect(ran).toHaveLength(1);
        expect(said).toStrictEqual(['system.failed', 'system.failed', 'system.failed']);
    });

    test('an answer the engine did not ask for is refused on its own side: no base64 fails, past 64 KiB is too large, at the bound is read', async () => {
        // Given - answers of no base64, of a file past the bound, of one at it, and words far past it, counted first
        const past = Buffer.from(new Uint8Array(64 * 1024 + 1)).toString('base64');
        const bound = Buffer.from(new Uint8Array(64 * 1024)).toString('base64');

        // When - each is read
        const said = [
            await ended(answering(0, '%%% not base64 %%%').read(background(), 'a', 'b')),
            await ended(answering(0, 'QUJD=QUJD').read(background(), 'a', 'b')),
            await ended(answering(0, past).read(background(), 'a', 'b')),
            await ended(answering(0, bound).read(background(), 'a', 'b')),
            await ended(answering(0, '%'.repeat(8 * 1024 * 1024)).read(background(), 'a', 'b')),
        ];

        // Then - each refused in the door's words, the file at the bound read
        expect(said).toStrictEqual([
            'system.failed',
            'system.failed',
            'system.too-large',
            'kept',
            'system.too-large',
        ]);
    });

    test('a program is not installed only when the guest says so; a run that ends otherwise fails, and is never read as not installed', async () => {
        // Given - guests whose run ends 1, as tart exec ends when it could not ask, and 2
        const one = answering(1, '');
        const two = answering(2, '');

        // When - each is asked for a program
        const said = [
            await ended(one.installed(background(), '/usr/bin/gh')),
            await ended(two.installed(background(), '/usr/bin/gh')),
        ];

        // Then - both failed
        expect(said).toStrictEqual(['system.failed', 'system.failed']);
    });
});
