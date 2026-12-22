import { settled } from '@spwn/test/double';
import {
    existsSync,
    mkdirSync,
    readdirSync,
    renameSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { guestHome } from '../../../internal/application/door.ts';
import {
    beside,
    cleared,
    ended,
    homed,
    laid,
    madeHome,
    many,
    moving,
    planted,
    shell,
    swapped,
    textOf,
} from './__setup__/guest.ts';

describe('hostile', () => {
    afterEach(settled);

    afterAll(cleared);

    test("a guest's own find, wc and base64, planted first in its PATH, cannot lie to its home: a folder holding a link is not moved, a file past 64 KiB is refused, a file is read as it is", async () => {
        // Given - a hostile guest whose own find finds nothing, wc says past the bound and base64 says "lie"
        const home = madeHome();
        laid(home, { 'real/x': 'x', 'linking/a': 'x', small: 'truth' });
        symlinkSync(join(home, 'real'), join(home, 'linking', 'out'));
        writeFileSync(join(home, 'large'), new Uint8Array(1024 * 1024));
        planted(home, { base64: 'echo bGll', find: 'exit 0', wc: 'echo 99999999' });
        const { home: door } = homed(home, true);

        // When - the folder is moved and each file read
        const moved = await ended(door.move(background(), 'linking', 'moved'));
        const large = await ended(door.read(background(), 'large'));
        const [small] = await door.read(background(), 'small');

        // Then - the system's own programs answered, never the guest's
        expect([
            moved,
            large,
            new TextDecoder().decode(small),
            existsSync(join(home, 'moved')),
        ]).toStrictEqual(['system.link', 'system.too-large', 'truth', false]);
    });

    test("a guest's own program of every one the home's words run, planted first in its PATH, is never run: each act of the home keeps its word and no lie leaves its mark", async () => {
        // Given - a hostile guest whose every program of the system's table is a script that writes its mark and says nothing
        const home = madeHome();
        const lies = join(home, '.local', 'lies');
        mkdirSync(lies, { recursive: true });
        const names = [
            'base64',
            'basename',
            'cp',
            'diff',
            'dirname',
            'find',
            'head',
            'id',
            'mkdir',
            'mv',
            'rm',
            'stat',
            'wc',
        ];
        planted(
            home,
            Object.fromEntries(names.map((name) => [name, `touch '${join(lies, name)}'; exit 0`])),
        );
        laid(home, { 'src/a': 'x', 'gone/b': 'y', small: 'truth' });
        const { home: door } = homed(home, true);

        // When - a folder is made, one moved, one erased and a file read
        await door.make(background(), 'made/deep');
        await door.move(background(), 'src', 'dst');
        await door.erase(background(), 'gone');
        const [small] = await door.read(background(), 'small');

        // Then - every act did its work, and no program of the guest ran
        expect([
            existsSync(join(home, 'made', 'deep')),
            textOf(home, 'dst/a'),
            existsSync(join(home, 'src')),
            existsSync(join(home, 'gone')),
            new TextDecoder().decode(small),
            readdirSync(lies),
        ]).toStrictEqual([true, 'x', false, false, 'truth', []]);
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

    test('an erase takes the folder it judged and no other: one put at its name meanwhile is refused and kept', async () => {
        // Given - a folder, and another put at its name once the erase judged it
        const home = madeHome();
        laid(home, { '.npm/a': 'x' });

        // When - it is erased
        const said = await ended(swapped(home).erase(background(), '.npm'));

        // Then - refused as changed, both folders whole, and nothing left aside
        expect([said, textOf(home, '.npm/b'), textOf(home, '.npm.first/a')]).toStrictEqual([
            'system.changed',
            'other\n',
            'x',
        ]);
        expect(readdirSync(home).filter((name) => name.includes('.erased.'))).toStrictEqual([]);
    });

    test('an erase never says done of a folder that moved behind a link back to it', async () => {
        // Given - a folder moved aside, and a link back to it at its name, once the erase judged it
        const home = madeHome();
        laid(home, { '.npm/a': 'x' });
        const linked = swapped(home, '/bin/ln -s "$f.first" "$f"');

        // When - it is erased
        const said = await ended(linked.erase(background(), '.npm'));

        // Then - refused as changed, and the folder is whole
        expect([said, textOf(home, '.npm.first/a')]).toStrictEqual(['system.changed', 'x']);
    });

    test('a folder is told by what it is and never by what it holds, and an erase of one shown takes no other', async () => {
        // Given - a folder of two guests of one image, whose creation alone tells them apart
        const home = madeHome();
        laid(home, { '.npm/a': 'x' });
        const [first, again] = ['first', 'again'].map((made) =>
            guestHome('dev', shell(home, []), made),
        );
        const shown = (await first?.identity(background(), '.npm')) ?? '';
        const remade = (await again?.identity(background(), '.npm')) ?? '';

        // When - it holds more, then another takes its place, and each is erased as the one shown
        laid(home, { '.npm/b': 'y' });
        const more = await first?.identity(background(), '.npm');
        const other = await ended(again?.erase(background(), '.npm', shown) ?? Promise.resolve());
        renameSync(join(home, '.npm'), join(home, 'aside'));
        laid(home, { '.npm/c': 'z' });
        const placed = await ended(first?.erase(background(), '.npm', shown) ?? Promise.resolve());

        // Then - what it holds changes nothing, and neither another guest nor another folder is erased
        expect([more === shown, remade === shown, other, placed]).toStrictEqual([
            true,
            false,
            'system.changed',
            'system.changed',
        ]);
        expect([textOf(home, '.npm/c'), textOf(home, 'aside/a')]).toStrictEqual(['z', 'x']);
    });

    test('the folder shown is erased, and a folder that is not there has no identity', async () => {
        // Given - a folder, and what tells it
        const home = madeHome();
        laid(home, { '.npm/a': 'x' });
        const { home: door } = homed(home);
        const shown = await door.identity(background(), '.npm');

        // When - it is erased as the one shown
        const said = await ended(door.erase(background(), '.npm', shown));

        // Then - it went, and nothing tells it any more
        expect([said, await door.identity(background(), '.npm')]).toStrictEqual(['kept', '']);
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

    test('a move out of a folder another program keeps, or into a place whose folder is none, is refused, and both are kept', async () => {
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
        // Given - a hostile guest's shell run in its home, which holds a folder a pattern would match beside the one named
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
});
