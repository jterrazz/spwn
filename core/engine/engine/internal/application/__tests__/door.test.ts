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
// proof gives as its HOME, or none; every command is written down.
function guest(home: string | undefined): {
    readonly door: ReturnType<typeof guestDoor>;
    readonly ran: string[][];
} {
    const ran: string[][] = [];
    const door = guestDoor('dev', async (_context, command) => {
        ran.push([...command]);
        const done = Bun.spawnSync([...command], {
            env: { PATH: '/usr/bin:/bin', ...(home === undefined ? {} : { HOME: home }) },
            stderr: 'pipe',
            stdout: 'pipe',
        });
        return await Promise.resolve({ exit: done.exitCode, output: done.stdout.toString() });
    });
    return { door, ran };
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

describe('guestDoor', () => {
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
});
