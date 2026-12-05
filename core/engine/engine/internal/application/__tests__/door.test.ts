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

import { guest as onAMarkedGuest, guestMarker } from '@spwn/test/bin';

import type { Home } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { FailureError } from '../../../../../kernel/failure/failure.ts';
import { guestDoor, guestHome } from '../door.ts';
import type { Run } from '../door.ts';

// value: a command of the guest run by this computer's own shell as the guest's agent runs it, with the home the
// proof gives as its HOME, or none; every command is written down.
function shell(home: string | undefined, ran: string[][]): Run {
    return async (_context, command) => {
        ran.push([...command]);
        const done = Bun.spawnSync([...command], {
            env: { PATH: '/usr/bin:/bin', ...(home === undefined ? {} : { HOME: home }) },
            stderr: 'pipe',
            stdout: 'pipe',
        });
        return await Promise.resolve({ exit: done.exitCode, output: done.stdout.toString() });
    };
}

// value: a guest held by this computer's own shell, through its file door.
function guest(home: string | undefined): {
    readonly door: ReturnType<typeof guestDoor>;
    readonly ran: string[][];
} {
    const ran: string[][] = [];
    return { door: guestDoor('dev', shell(home, ran)), ran };
}

// value: a guest held by this computer's own shell, through its home.
function homed(home: string | undefined): { readonly home: Home; readonly ran: string[][] } {
    const ran: string[][] = [];
    return { home: guestHome('dev', shell(home, ran)), ran };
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

// value: a folder of the home laid with files, each path from the home to its text.
function laid(home: string, files: Readonly<Record<string, string>>): void {
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(join(home, path, '..'), { recursive: true });
        writeFileSync(join(home, path), text);
    }
}

// value: the text of a file of the home, or none when nothing has that name.
function text(home: string, path: string): string | undefined {
    return existsSync(join(home, path))
        ? Bun.spawnSync(['/bin/cat', join(home, path)]).stdout.toString()
        : undefined;
}

describe('guestHome', () => {
    test('a folder there is held, and a file, a name not there and a folder past a file are none; a link at it or on its way is refused', async () => {
        // Given - a folder, a file, a link to a folder and a folder behind a link
        const home = madeHome();
        laid(home, { '.npm/a': 'x', 'real/b/c': 'x' });
        symlinkSync(join(home, 'real'), join(home, 'linked'));
        const { home: door } = homed(home);

        // When - each is asked
        const said = [
            await ended(door.holds(background(), '.npm')),
            await door.holds(background(), '.npm'),
            await door.holds(background(), '.npm/a'),
            await door.holds(background(), 'none'),
            await door.holds(background(), '.npm/a/b'),
            await ended(door.holds(background(), 'linked')),
            await ended(door.holds(background(), 'linked/b')),
        ];

        // Then - held, none, and refused in the words of the files door
        expect(said).toStrictEqual([
            'kept',
            true,
            false,
            false,
            false,
            'system.link',
            'system.link',
        ]);
    });

    test('an erase takes the folder with everything under it, a link under it as a name and what it names kept', async () => {
        // Given - npm's folder, holding a folder and a link out of it
        const home = madeHome();
        laid(home, { '.npm/_cacache/a': 'x', '.npm/b': 'x', kept: 'mine' });
        symlinkSync(join(home, 'kept'), join(home, '.npm', 'out'));
        const { home: door } = homed(home);

        // When - it is erased
        await door.erase(background(), '.npm');

        // Then - the folder is gone, and what the link named is kept
        expect([existsSync(join(home, '.npm')), text(home, 'kept')]).toStrictEqual([false, 'mine']);
    });

    test('an erase of a link, of a folder behind one, of no folder, or in a folder another program keeps is refused, and nothing goes', async () => {
        // Given - a link to a folder, a folder behind it, a file, and another program's cache beside Spwn's own
        const home = madeHome();
        laid(home, {
            'real/b/x': 'x',
            plain: 'x',
            '.local/state/other/s': 'x',
            '.cache/other/x': 'x',
            '.local/state/spwn-next/s': 'x',
            '.cache/spwn-next/x': 'x',
        });
        symlinkSync(join(home, 'real'), join(home, 'linked'));
        const { home: door } = homed(home);

        // When - each is erased
        const said = [
            await ended(door.erase(background(), 'linked')),
            await ended(door.erase(background(), 'linked/b')),
            await ended(door.erase(background(), 'plain')),
            await ended(door.erase(background(), 'none')),
            await ended(door.erase(background(), '.cache/other')),
            await ended(door.erase(background(), '.cache/spwn-next')),
        ];

        // Then - each refused in its words, everything kept but Spwn's own cache, which no other program keeps
        expect([
            said,
            text(home, 'real/b/x'),
            existsSync(join(home, 'linked')),
            text(home, '.cache/other/x'),
            existsSync(join(home, '.cache/spwn-next')),
        ]).toStrictEqual([
            [
                'system.link',
                'system.link',
                'system.no-folder',
                'system.no-folder',
                'extension.claimed',
                'kept',
            ],
            'x',
            true,
            'x',
            false,
        ]);
    });

    test('a name that is no clean path below the home is refused before anything runs, for every act', async () => {
        // Given - a guest whose home holds a folder beside it
        const home = madeHome();
        const { home: door, ran } = homed(home);

        // When - names that leave the home are asked of each act
        const said = [
            await ended(door.holds(background(), '../x')),
            await ended(door.erase(background(), '../x')),
            await ended(door.erase(background(), '/etc')),
            await ended(door.erase(background(), '.npm/../../x')),
            await ended(door.erase(background(), '')),
            await ended(door.make(background(), '../x')),
            await ended(door.move(background(), '.npm', '../x')),
            await ended(door.move(background(), '../x', '.npm')),
            await ended(door.read(background(), '../x')),
        ];

        // Then - each outside, and the guest ran nothing
        expect([said, ran]).toStrictEqual([Array.from({ length: 9 }, () => 'system.outside'), []]);
    });

    test('a move lands the folder at its place, every byte kept, and the source goes only then', async () => {
        // Given - npm's folder left in the home, and the place its settings name
        const home = madeHome();
        laid(home, { '.npm/_cacache/a': 'bytes', '.npm/b': 'more', '.cache/x': 'x' });
        const { home: door } = homed(home);

        // When - it is moved below `.cache`
        await door.move(background(), '.npm', '.cache/npm');

        // Then - the folder is at its place, and the source is gone
        expect([
            text(home, '.cache/npm/_cacache/a'),
            text(home, '.cache/npm/b'),
            existsSync(join(home, '.npm')),
        ]).toStrictEqual(['bytes', 'more', false]);
    });

    test('a move to a place that holds something, before anything is copied, through a link, of a folder holding a link or a file of a second name, or into a folder another program keeps, is refused, and both places are kept', async () => {
        // Given - a source, a place that holds something, a source no copy could read, a link on the way to a place,
        // a source holding a link and one holding a file of a second name, and another program's cache
        const home = madeHome();
        laid(home, {
            '.npm/a': 'source',
            '.cache/npm/kept': 'there',
            'locked/a': 'x',
            'real/x': 'x',
            'linking/a': 'x',
            'twice/a': 'x',
            '.local/state/other/s': 'x',
            '.cache/other/x': 'x',
        });
        chmodSync(join(home, 'locked', 'a'), 0o000);
        symlinkSync(join(home, 'real'), join(home, 'linked'));
        symlinkSync(join(home, 'real'), join(home, 'linking', 'out'));
        linkSync(join(home, 'twice', 'a'), join(home, 'second'));
        const { home: door } = homed(home);

        // When - each is moved
        const said = [
            await ended(door.move(background(), '.npm', '.cache/npm')),
            await ended(door.move(background(), 'locked', '.cache/npm')),
            await ended(door.move(background(), '.npm', 'linked/npm')),
            await ended(door.move(background(), 'linked', 'moved')),
            await ended(door.move(background(), 'linking', 'moved')),
            await ended(door.move(background(), 'twice', 'moved')),
            await ended(door.move(background(), '.npm', '.cache/other/npm')),
            await ended(door.move(background(), 'none', 'moved')),
        ];
        chmodSync(join(home, 'locked', 'a'), 0o600);

        // Then - each refused in its words, every source and place as it was
        expect([
            said,
            text(home, '.npm/a'),
            text(home, '.cache/npm/kept'),
            existsSync(join(home, 'real', 'npm')),
            existsSync(join(home, 'moved')),
            existsSync(join(home, '.cache', 'other', 'npm')),
        ]).toStrictEqual([
            [
                'system.taken',
                'system.taken',
                'system.link',
                'system.link',
                'system.link',
                'system.two-names',
                'extension.claimed',
                'system.no-folder',
            ],
            'source',
            'there',
            false,
            false,
            false,
        ]);
    });

    test('a folder is made with every folder on its way, and never through a link nor in a folder another program keeps', async () => {
        // Given - a link to a folder and another program's cache
        const home = madeHome();
        laid(home, { 'real/x': 'x', '.local/state/other/s': 'x', '.cache/other/x': 'x' });
        symlinkSync(join(home, 'real'), join(home, 'linked'));
        const { home: door } = homed(home);

        // When - folders are made
        await door.make(background(), 'a/b/c');
        const said = [
            await ended(door.make(background(), 'linked/b')),
            await ended(door.make(background(), '.cache/other/b')),
        ];

        // Then - the one below the home is made, the others refused and nothing made
        expect([
            existsSync(join(home, 'a', 'b', 'c')),
            said,
            existsSync(join(home, 'real', 'b')),
            existsSync(join(home, '.cache', 'other', 'b')),
        ]).toStrictEqual([true, ['system.link', 'extension.claimed'], false, false]);
    });

    test('a file is read whole, a name not there is none, and a link, a file of a second name, no plain file and a file past 64 KiB are refused', async () => {
        // Given - settings of every byte, and each refusal
        const home = madeHome();
        const bytes = Uint8Array.from({ length: 300 }, (_, at) => at % 256);
        writeFileSync(join(home, '.npmrc'), bytes);
        laid(home, { 'real/x': 'x', 'twice': 'x', 'folder/x': 'x' });
        symlinkSync(join(home, 'real', 'x'), join(home, 'linked'));
        linkSync(join(home, 'twice'), join(home, 'second'));
        writeFileSync(join(home, 'large'), new Uint8Array(64 * 1024 + 1));
        const { home: door } = homed(home);

        // When - each is read
        const [read, there] = await door.read(background(), '.npmrc');
        const said = [
            (await door.read(background(), 'none'))[1],
            await ended(door.read(background(), 'linked')),
            await ended(door.read(background(), 'twice')),
            await ended(door.read(background(), 'folder')),
            await ended(door.read(background(), 'large')),
        ];

        // Then - the bytes, and each in its words
        expect([Buffer.from(read).equals(Buffer.from(bytes)), there, said]).toStrictEqual([
            true,
            true,
            [false, 'system.link', 'system.two-names', 'system.not-a-file', 'system.too-large'],
        ]);
    });

    test('a whole path below the home is named from it; the home itself, a path outside it, one not clean, and one in a folder another program keeps are none or refused; a guest that says no home has no door', async () => {
        // Given - a guest whose home holds another program's cache
        const home = madeHome();
        laid(home, { '.local/state/other/s': 'x', '.cache/other/x': 'x' });
        const { home: door } = homed(home);
        const homeless = homed(undefined).home;

        // When - each path is asked
        const said = [
            await door.within(background(), `${home}/.cache/npm`),
            await door.within(background(), home),
            await door.within(background(), `${home}/`),
            await door.within(background(), '/etc/npm'),
            await door.within(background(), `${home}/../x`),
            await door.within(background(), '.cache/npm'),
            await ended(door.within(background(), `${home}/.cache/other/npm`)),
            await ended(homeless.within(background(), '/home/dev/.cache/npm')),
            await ended(homeless.holds(background(), '.npm')),
        ];

        // Then - named, none, refused
        expect(said).toStrictEqual([
            ['.cache/npm', true],
            ['', false],
            ['', false],
            ['', false],
            ['', false],
            ['', false],
            'extension.claimed',
            'system.no-door',
            'system.no-door',
        ]);
    });
});

// value: a call of sudo on the marked throwaway guest, which must answer.
function sudo(...words: readonly string[]): void {
    const told = Bun.spawnSync(['sudo', '-n', ...words], { stderr: 'pipe' });
    if (told.exitCode !== 0) {
        throw new Error(`sudo ${words.join(' ')}: ${told.stderr.toString()}`);
    }
}

// value: a user no account of a throwaway guest holds.
const stranger = '4242';

// value: the way a proof of another account's file and of another disk is declared: they need root to be laid, so
// they run on a marked throwaway guest alone, where sudo is the guest's.
const onGuest = onAMarkedGuest(guestMarker) ? describe : describe.skip;

onGuest('guestHome on a marked guest', () => {
    const mounted: string[] = [];

    afterEach(() => {
        for (const at of mounted.splice(0)) {
            Bun.spawnSync(['sudo', '-n', 'umount', at]);
        }
        for (const home of homes) {
            Bun.spawnSync(['sudo', '-n', 'chown', '-R', `${String(process.getuid?.() ?? 0)}`, home]);
        }
    });

    test('an erase of a folder holding a file of another account, or a folder of another disk, is refused, and nothing goes', async () => {
        // Given - a folder holding another account's file, and one holding a folder of another disk with a file
        const home = madeHome();
        laid(home, { 'theirs/x': 'x', 'mine/x': 'x', 'disk/x': 'x' });
        sudo('chown', '-h', `${stranger}:${stranger}`, join(home, 'theirs', 'x'));
        mkdirSync(join(home, 'disk', 'other'));
        sudo('mount', '-t', 'tmpfs', '-o', 'size=1m', 'tmpfs', join(home, 'disk', 'other'));
        mounted.push(join(home, 'disk', 'other'));
        sudo('sh', '-c', `echo x > '${join(home, 'disk', 'other', 'y')}'`);
        const { home: door } = homed(home);

        // When - each is erased
        const said = [
            await ended(door.erase(background(), 'theirs')),
            await ended(door.erase(background(), 'disk')),
        ];

        // Then - both refused, and every file kept
        expect([
            said,
            existsSync(join(home, 'theirs', 'x')),
            existsSync(join(home, 'disk', 'x')),
            existsSync(join(home, 'disk', 'other', 'y')),
        ]).toStrictEqual([['system.not-owner', 'system.other-disk'], true, true, true]);
    });
});
