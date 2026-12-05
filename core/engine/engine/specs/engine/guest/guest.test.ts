import { settled } from '@spwn/test/double';
import {
    chmodSync,
    existsSync,
    linkSync,
    mkdirSync,
    readdirSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import type { Home } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { guestHome } from '../../../internal/application/door.ts';
import { cleared, ended, homes, madeHome, onGuest, shell } from './__setup__/guest.ts';

// value: a guest held by this computer's own shell, through its home; a hostile one as `inGuest` runs it.
function homed(
    home: string | undefined,
    hostile = false,
): { readonly home: Home; readonly ran: string[][] } {
    const ran: string[][] = [];
    return { home: guestHome('dev', shell(home, ran, hostile)), ran };
}

// value: the user's own programs of a hostile guest, each a script in `~/.local/bin` that lies in its place.
function planted(home: string, programs: Readonly<Record<string, string>>): void {
    mkdirSync(join(home, '.local', 'bin'), { recursive: true });
    for (const [name, script] of Object.entries(programs)) {
        writeFileSync(join(home, '.local', 'bin', name), `#!/bin/sh\n${script}\n`);
        chmodSync(join(home, '.local', 'bin', name), 0o755);
    }
}

// value: a folder of the home holding many small files, so that a copy and a comparison of it take a while.
function many(home: string, folder: string, count: number): void {
    mkdirSync(join(home, folder), { recursive: true });
    for (let at = 0; at < count; at += 1) {
        writeFileSync(join(home, folder, `f${String(at).padStart(5, '0')}`), String(at));
    }
}

// invariant: a shell a proof starts beside a move dies with its proof, whatever the proof ended with.
async function beside<T>(script: string, words: readonly string[], act: () => Promise<T>): Promise<T> {
    const started = Bun.spawn(['/bin/sh', '-c', script, 'ext-harden-beside', ...words], {
        stderr: 'ignore',
        stdout: 'ignore',
    });
    try {
        return await act();
    } finally {
        started.kill('SIGKILL');
        await started.exited;
    }
}

// value: the names a folder of the home holds that a move leaves while it copies.
function moving(home: string, folder: string): readonly string[] {
    return readdirSync(join(home, folder)).filter((name) => name.includes('.moving.'));
}

// value: a folder of the home laid with files, each path from the home to its text.
function laid(home: string, files: Readonly<Record<string, string>>): void {
    for (const [path, words] of Object.entries(files)) {
        mkdirSync(join(home, path, '..'), { recursive: true });
        writeFileSync(join(home, path), words);
    }
}

// value: the text of a file of the home, or none when nothing has that name.
function textOf(home: string, path: string): string | undefined {
    return existsSync(join(home, path))
        ? Bun.spawnSync(['/bin/cat', join(home, path)]).stdout.toString()
        : undefined;
}

// value: a call of sudo on the marked throwaway guest, which must answer.
function sudo(...words: readonly string[]): void {
    const told = Bun.spawnSync(['sudo', '-n', ...words], { stderr: 'pipe' });
    if (told.exitCode !== 0) {
        throw new Error(`sudo ${words.join(' ')}: ${told.stderr.toString()}`);
    }
}

// value: a user no account of a throwaway guest holds.
const stranger = '4242';

// value: a disk of memory is mounted by `mount -t tmpfs`, which a marked Linux guest has and a Mac does not.
const onLinux = process.platform === 'linux' ? onGuest : describe.skip;

describe('guest', () => {
    afterEach(settled);

    afterAll(cleared);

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
        expect([existsSync(join(home, '.npm')), textOf(home, 'kept')]).toStrictEqual([
            false,
            'mine',
        ]);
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
            textOf(home, 'real/b/x'),
            existsSync(join(home, 'linked')),
            textOf(home, '.cache/other/x'),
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
        // Given - a guest
        const { home: door, ran } = homed(madeHome());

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
            textOf(home, '.cache/npm/_cacache/a'),
            textOf(home, '.cache/npm/b'),
            existsSync(join(home, '.npm')),
        ]).toStrictEqual(['bytes', 'more', false]);
    });

    test('a move to a place that holds something, before anything is copied, through a link, of a folder holding a link or a file of a second name, or into a folder another program keeps, is refused, and both places are kept', async () => {
        // Given - a held place, an unreadable source, links, a second name, and another program's cache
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
            textOf(home, '.npm/a'),
            textOf(home, '.cache/npm/kept'),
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
        laid(home, { 'real/x': 'x', twice: 'x', 'folder/x': 'x' });
        symlinkSync(join(home, 'real', 'x'), join(home, 'linked'));
        linkSync(join(home, 'twice'), join(home, 'second'));
        writeFileSync(join(home, 'large'), new Uint8Array(64 * 1024 + 1));
        const { home: door } = homed(home);

        // When - each is read
        const [read, there] = await door.read(background(), '.npmrc');
        const [, none] = await door.read(background(), 'none');
        const said = [
            await ended(door.read(background(), 'linked')),
            await ended(door.read(background(), 'twice')),
            await ended(door.read(background(), 'folder')),
            await ended(door.read(background(), 'large')),
        ];

        // Then - the bytes, and each in its words
        expect([Buffer.from(read).equals(Buffer.from(bytes)), there, none, said]).toStrictEqual([
            true,
            true,
            false,
            ['system.link', 'system.two-names', 'system.not-a-file', 'system.too-large'],
        ]);
    });

    test('a whole path below the home is named from it; the home itself, a path outside it, one not clean, and one in a folder another program keeps are none or refused; a guest that says no home has no door', async () => {
        // Given - a guest whose home holds another program's cache, and one that says no home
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

    test("a guest's own find, wc and base64, planted first in its PATH, cannot lie to its home: a folder holding a link is not moved, a file past 64 KiB is refused, a file is read as it is", async () => {
        // Given - a hostile guest whose ~/.local/bin finds nothing, answers every size as past the bound and every file
        // as "lie"
        const home = madeHome();
        laid(home, { 'real/x': 'x', 'linking/a': 'x', small: 'truth' });
        symlinkSync(join(home, 'real'), join(home, 'linking', 'out'));
        writeFileSync(join(home, 'large'), new Uint8Array(1024 * 1024));
        planted(home, { base64: 'echo bGll', find: 'exit 0', wc: 'echo 99999999' });
        const { home: door } = homed(home, true);

        // When - the folder is moved and each file read
        const said = [
            await ended(door.move(background(), 'linking', 'moved')),
            await ended(door.read(background(), 'large')),
            new TextDecoder().decode((await door.read(background(), 'small'))[0]),
        ];

        // Then - the system's own programs answered, never the guest's
        expect([said, existsSync(join(home, 'moved'))]).toStrictEqual([
            ['system.link', 'system.too-large', 'truth'],
            false,
        ]);
    });

    test('a move whose source changes while it is copied is refused, the source kept and nothing landed', async () => {
        // Given - a folder a writer keeps adding to
        const home = madeHome();
        laid(home, { '.npm/a': 'x', '.npm/grow': '' });
        const { home: door } = homed(home);

        // When - it is moved while the writer writes
        const said = await beside(
            'while :; do echo x >> "$1"; done',
            [join(home, '.npm', 'grow')],
            async () => await ended(door.move(background(), '.npm', 'moved')),
        );

        // Then - refused as changed, the source kept, nothing at the place nor left beside it
        expect([
            said,
            textOf(home, '.npm/a'),
            existsSync(join(home, 'moved')),
            moving(home, '.'),
        ]).toStrictEqual(['system.changed', 'x', false, []]);
    });

    test('a move whose source changes after its copy landed keeps the source', async () => {
        // Given - a folder long to compare, and a writer that adds to the source once the copy lands
        const home = madeHome();
        many(home, '.npm', 1500);
        laid(home, { '.npm/zz': 'x' });
        const { home: door } = homed(home);

        // When - it is moved
        const said = await beside(
            'until [ -e "$1" ]; do :; done; echo y >> "$2"',
            [join(home, 'moved', 'zz'), join(home, '.npm', 'zz')],
            async () => await ended(door.move(background(), '.npm', 'moved')),
        );

        // Then - refused as changed, and the source kept whole
        expect([said, textOf(home, '.npm/zz'), textOf(home, '.npm/f00000')]).toStrictEqual([
            'system.changed',
            'xy\n',
            '0',
        ]);
    });

    test('a move to a place that comes to hold something while the source is copied is refused, the copy taken back and both kept', async () => {
        // Given - a folder long to copy, and a writer that makes the place once the copy starts
        const home = madeHome();
        many(home, '.npm', 1500);
        mkdirSync(join(home, '.cache'));
        const { home: door } = homed(home);

        // When - it is moved below `.cache`
        const said = await beside(
            'g=$1; t=$2; until set -- "$g"/.npm.moving.*; [ -e "$1" ]; do :; done; mkdir "$t"; echo w > "$t/w"',
            [join(home, '.cache'), join(home, '.cache', 'npm')],
            async () => await ended(door.move(background(), '.npm', '.cache/npm')),
        );

        // Then - refused as taken, the place holds what the writer put alone, the source kept, no copy left
        expect([
            said,
            readdirSync(join(home, '.cache', 'npm')),
            textOf(home, '.npm/f00000'),
            moving(home, '.cache'),
        ]).toStrictEqual(['system.taken', ['w'], '0', []]);
    });

    test("a move out of a folder another program keeps, or into a place whose folder is none, is refused, and both are kept", async () => {
        // Given - another program's cache, a plain file and the source
        const home = madeHome();
        laid(home, {
            '.local/state/other/s': 'x',
            '.cache/other/x': 'x',
            '.npm/a': 'source',
            plain: 'x',
        });
        const { home: door } = homed(home);

        // When - each is moved
        const said = [
            await ended(door.move(background(), '.cache/other', 'taken')),
            await ended(door.move(background(), '.npm', 'plain/npm')),
            await ended(door.move(background(), '.npm', 'none/npm')),
        ];

        // Then - each refused in its words, every source as it was, nothing landed
        expect([
            said,
            textOf(home, '.cache/other/x'),
            textOf(home, '.npm/a'),
            existsSync(join(home, 'taken')),
            existsSync(join(home, 'none')),
            moving(home, '.'),
        ]).toStrictEqual([
            ['extension.claimed', 'system.no-folder', 'system.no-folder'],
            'x',
            'source',
            false,
            false,
            [],
        ]);
    });

    test("a path's words are never read as a pattern in the folder the guest's shell runs in", async () => {
        // Given - a hostile guest whose shell runs in its home, holding a folder a pattern would match beside the one named
        const home = madeHome();
        laid(home, { 'a */x': 'mine', 'a b/x': 'other' });
        const { home: door } = homed(home, true);

        // When - the folder named `a *` is held, then erased
        const held = await door.holds(background(), 'a *');
        await door.erase(background(), 'a *');

        // Then - it was held and is gone, the other kept
        expect([held, existsSync(join(home, 'a *')), textOf(home, 'a b/x')]).toStrictEqual([
            true,
            false,
            'other',
        ]);
    });

    test('a root of state that is a link refuses every act that judges a folder, and nothing goes', async () => {
        // Given - a home whose `.local/state` is a link to a folder of its own, and a cache
        const home = madeHome();
        laid(home, { 'elsewhere/other/s': 'x', '.cache/x/y': 'y' });
        symlinkSync(join(home, 'elsewhere'), join(home, '.local', 'state'));
        const { home: door } = homed(home);

        // When - the cache is erased, moved, and a folder made
        const said = [
            await ended(door.erase(background(), '.cache/x')),
            await ended(door.move(background(), '.cache/x', 'moved')),
            await ended(door.make(background(), 'made')),
        ];

        // Then - each refused, nothing gone nor made
        expect([
            said,
            textOf(home, '.cache/x/y'),
            existsSync(join(home, 'moved')),
            existsSync(join(home, 'made')),
        ]).toStrictEqual([
            ['extension.claimed', 'extension.claimed', 'extension.claimed'],
            'y',
            false,
            false,
        ]);
    });

    onGuest('on a marked guest', () => {
        const mounted: string[] = [];

        const given = (): void => {
            for (const at of mounted.splice(0)) {
                Bun.spawnSync(['sudo', '-n', 'umount', at]);
            }
            for (const home of homes) {
                Bun.spawnSync(['sudo', '-n', 'chown', '-R', String(process.getuid?.() ?? 0), home]);
            }
        };

        test('an erase of a folder holding a file of another account is refused, and nothing goes', async () => {
            // Given - a folder holding another account's file, and one of the proof's own beside it
            const home = madeHome();
            laid(home, { 'theirs/x': 'x', 'theirs/y': 'y', 'mine/x': 'x' });
            sudo('chown', '-h', `${stranger}:${stranger}`, join(home, 'theirs', 'x'));
            const { home: door } = homed(home);

            // When - it is erased, then the file is given back
            const erased = async (): Promise<readonly unknown[]> => [
                await ended(door.erase(background(), 'theirs')),
                existsSync(join(home, 'theirs', 'x')),
                existsSync(join(home, 'theirs', 'y')),
            ];
            const said = await erased().finally(given);

            // Then - refused, and every file kept
            expect(said).toStrictEqual(['system.not-owner', true, true]);
        });

        onLinux('on Linux, where a proof mounts a disk of memory', () => {
            test('an erase of a folder holding a folder of another disk is refused, and nothing goes', async () => {
                // Given - a folder holding a folder of another disk with a file, the proof's own
                const home = madeHome();
                laid(home, { 'disk/x': 'x' });
                mkdirSync(join(home, 'disk', 'other'));
                const me = String(process.getuid?.() ?? 0);
                const group = String(process.getgid?.() ?? 0);
                const options = `size=1m,mode=0700,uid=${me},gid=${group}`;
                sudo('mount', '-t', 'tmpfs', '-o', options, 'tmpfs', join(home, 'disk', 'other'));
                mounted.push(join(home, 'disk', 'other'));
                writeFileSync(join(home, 'disk', 'other', 'y'), 'x');
                const { home: door } = homed(home);

                // When - it is erased, then the disk is unmounted
                const erased = async (): Promise<readonly unknown[]> => [
                    await ended(door.erase(background(), 'disk')),
                    existsSync(join(home, 'disk', 'x')),
                    existsSync(join(home, 'disk', 'other', 'y')),
                ];
                const said = await erased().finally(given);

                // Then - refused, and every file kept
                expect(said).toStrictEqual(['system.other-disk', true, true]);
            });
        });
    });
});
