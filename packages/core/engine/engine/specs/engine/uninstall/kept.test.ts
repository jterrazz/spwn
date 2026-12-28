import { chmodSync, mkdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Files } from '../../../../system/contract/files.ts';
import {
    app,
    cleaned,
    doorOn,
    heldIn,
    kept,
    lay,
    names,
    program,
    uninstallable,
    uninstalling,
    without,
} from '../../../__tests__/engine/installed.ts';

afterEach(cleaned);

// value: a door on the folder of the apps whose first discard fails, as a run killed while it took the app away.
function cutOnce(files: Files): Files {
    let cut = false;
    return {
        ...files,
        discard: async (context, path) => {
            if (!cut) {
                cut = true;
                throw new Error('killed');
            }
            await files.discard(context, path);
        },
    };
}

// value: a folder outside the home that holds the owner's files, some under the names of Spwn's, and the link to it laid
// at a name of the home in place of what was there.
function ledOutside(place: ReturnType<typeof uninstallable>, name: string): string {
    const outside = join(place.root, 'outside');
    lay(join(outside, 'kept/precious'), "the owner's");
    lay(join(outside, 'spwn-next/memory.db'), "the owner's rows");
    lay(join(outside, 'sh.spwn.next/rows'), "the owner's too");
    lay(join(outside, 'WebKit/sh.spwn.next/rows'), "the owner's too");
    rmSync(join(place.home, name), { force: true, recursive: true });
    mkdirSync(dirname(join(place.home, name)), { recursive: true });
    symlinkSync(outside, join(place.home, name));
    return outside;
}

// value: what the home, the folder of the apps and the folder outside hold.
function laidIn({ apps, home, root }: ReturnType<typeof uninstallable>): readonly unknown[] {
    return [home, apps, join(root, 'outside')].map(heldIn);
}

describe('kept', () => {
    test('a run killed while it discarded a folder of Spwn is finished by the next, and a neighbour of that form is kept', async () => {
        // Given - a state and an app each half discarded by a killed run, beside another's folder of that form
        const place = uninstallable();
        lay(join(place.home, '.local/state/.spwn-next.spwn-0123456789abcdef/memory.db'), 'rows');
        lay(join(place.apps, `.${app}.spwn-fedcba9876543210/${program}`), '1.0.0', 0o755);
        lay(
            join(place.home, '.local/state/.spwn-next-other.spwn-0123456789abcdef/kept'),
            "another's",
        );
        lay(join(place.home, '.local/state/.spwn-next.spwn-short/kept'), 'not a mark of the door');
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is uninstalled
        const [exit] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - what the killed run left of Spwn is gone, and the rest is there
        expect(exit).toBe(0);
        expect([names(join(place.home, '.local/state')), names(place.apps)]).toStrictEqual([
            ['.spwn-next-other.spwn-0123456789abcdef', '.spwn-next.spwn-short', 'other'],
            ['Other.app'],
        ]);
    });

    test('a run killed before the app is finished by the next: the app and the items of the keychain go then', async () => {
        // Given - Spwn installed, and a first run cut as it takes the app away
        const place = uninstallable();
        const keys = await kept();
        const cut = await uninstalling(place, {
            apps: cutOnce(await doorOn(place.root, place.apps)),
            keys,
        });

        // When - it is uninstalled and cut, then uninstalled again
        const [first] = await cut('engine', 'uninstall', '--confirm', 'uninstall');
        const between = [names(place.apps), keys.items().length];
        const again = await uninstalling(place, { keys });
        const [second, answered] = await again('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the first stopped with the app and the items there, the second took both and found the state gone
        expect([first === 0, between]).toStrictEqual([false, [['Other.app', app], 2]]);
        expect([second, names(place.apps), keys.items()]).toStrictEqual([0, ['Other.app'], []]);
        expect(answered).toContain(
            '"removed":["/Applications/Spwn Next.app","keychain: sh.spwn.next"]',
        );
    });

    test('a foreign file beside every part on the list stays as it was', async () => {
        // Given - Spwn installed, and a file of another beside its command, its state, its caches, its app and its disks
        const place = uninstallable();
        lay(join(place.home, '.cache/spwn-next/images/base'), 'cached');
        for (const beside of [
            '.local/bin/spwn-next-foreign',
            '.local/state/spwn-next.foreign',
            '.cache/spwn-next-foreign',
            'Library/Caches/sh.spwn.app/foreign',
            'Library/WebKit/sh.spwn.next.other',
            'Library/WebKit/sh.spwn.app/foreign',
            'Library/Preferences/sh.spwn.app.plist',
            'Library/Preferences/sh.spwn.next.other.plist',
            '.local/share/spwn-next/foreign',
            '.config/spwn-next/foreign',
            '.ssh/known_hosts',
        ]) {
            lay(join(place.home, beside), `foreign at ${beside}`);
        }
        lay(join(place.apps, 'Spwn Next.app.foreign'), 'foreign beside the app');
        const before = [heldIn(place.home), heldIn(place.apps)];
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is uninstalled
        const [exit] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the parts on the list are gone, and every foreign file is as it was
        expect(exit).toBe(0);
        expect([heldIn(place.home), heldIn(place.apps)]).toStrictEqual([
            without(
                before[0] ?? new Map(),
                '.local/bin/spwn-next',
                '.local/state/spwn-next',
                '.cache/spwn-next',
            ),
            without(before[1] ?? new Map(), app),
        ]);
    });

    test("the items of another service named like Spwn's stay in the keychain", async () => {
        // Given - Spwn installed, its keychain beside items of services named like its own
        const place = uninstallable();
        const keys = await kept();
        const encoder = new TextEncoder();
        for (const service of ['sh.spwn', 'sh.spwn.next.other', 'sh.spwn.nextgen']) {
            keys.others.set(service, new Map([['vault.head', encoder.encode(service)]]));
        }
        const told = await uninstalling(place, { keys });

        // When - it is uninstalled
        const [exit] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - Spwn's items are gone, and each lookalike's item is whole
        const others = [...keys.others].map(([service, items]) => [
            service,
            new TextDecoder().decode(items.get(service === 'com.other' ? 'token' : 'vault.head')),
        ]);
        expect([exit, keys.items()]).toStrictEqual([0, []]);
        expect(others).toStrictEqual([
            ['com.other', 'theirs'],
            ['sh.spwn', 'sh.spwn'],
            ['sh.spwn.next.other', 'sh.spwn.next.other'],
            ['sh.spwn.nextgen', 'sh.spwn.nextgen'],
        ]);
    });

    test("the caches of Spwn go, and the owner's preferences are kept and said", async () => {
        // Given - Spwn's caches and the owner's preferences in the home
        const place = uninstallable();
        lay(join(place.home, '.cache/spwn-next/images/base'), 'cached');
        lay(join(place.home, '.config/spwn-next/preferences.yaml'), 'colour: blue\n');
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is uninstalled
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the caches are said removed and gone, the preferences said left and whole
        expect(exit).toBe(0);
        expect(answered).toContain(`"${place.home}/.cache/spwn-next"`);
        expect(answered).toContain(
            `{"path":"${place.home}/.config/spwn-next","why":"your preferences, written by you; remove it by hand once you no longer want it"}`,
        );
        expect([
            names(join(place.home, '.cache')),
            readFileSync(join(place.home, '.config/spwn-next/preferences.yaml'), 'utf8'),
        ]).toStrictEqual([[], 'colour: blue\n']);
    });

    test('what the window keeps in the Library goes, and is said removed by its path', async () => {
        // Given - Spwn installed, with the storage, the cache and the preferences of its window in the Library
        const place = uninstallable();
        lay(
            join(place.home, 'Library/WebKit/sh.spwn.next/WebsiteData/LocalStorage/kept'),
            'a page',
        );
        lay(join(place.home, 'Library/Caches/sh.spwn.next/WebKit/NetworkCache/kept'), 'cached');
        lay(join(place.home, 'Library/Preferences/sh.spwn.next.plist'), 'its size');
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is uninstalled
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the three are gone and named, and the Library and its folders stay
        expect(exit).toBe(0);
        expect(answered).toContain(
            `"${place.home}/Library/WebKit/sh.spwn.next","${place.home}/Library/Caches/sh.spwn.next","${place.home}/Library/Preferences/sh.spwn.next.plist"`,
        );
        expect([
            names(join(place.home, 'Library/WebKit')),
            names(join(place.home, 'Library/Caches')),
            names(join(place.home, 'Library/Preferences')),
        ]).toStrictEqual([[], [], []]);
    });

    test('preferences macOS lets nobody take away are said so, and only a link is said no plain file', async () => {
        // Given - Spwn installed twice: its preferences in a folder that cannot be written, and led by a link
        const [barred, linked] = [uninstallable(), uninstallable()];
        const folder = join(barred.home, 'Library/Preferences');
        lay(join(folder, 'sh.spwn.next.plist'), 'its size');
        chmodSync(folder, 0o500);
        ledOutside(linked, 'Library/Preferences/sh.spwn.next.plist');

        // When - each is uninstalled
        const said: string[] = [];
        for (const place of [barred, linked]) {
            const told = await uninstalling(place, { keys: await kept() });
            const [, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');
            said.push(
                /sh\.spwn\.next\.plist","why":"(?<why>[^"]*)"/u.exec(answered)?.groups?.why ?? '',
            );
        }
        chmodSync(folder, 0o700);

        // Then - each says its own reason, and the barred file is there
        expect(said).toStrictEqual([
            'it could not be read or taken away, so it was kept; take it away by hand',
            'it is no plain file of its own, so it was kept as it is; take it away by hand if it is not yours',
        ]);
        expect(names(folder)).toStrictEqual(['sh.spwn.next.plist']);
    });

    test.each([
        ['the folder .local', '.local'],
        ['the folder of the command', '.local/bin'],
        ['the state', '.local/state/spwn-next'],
    ])(
        'no link is followed out of the home: %s as a link to a folder outside is refused, and nothing is taken away',
        async (_, name) => {
            // Given - Spwn installed, one of its folders a link to a folder outside the home
            const place = uninstallable();
            lay(join(place.home, '.cache/spwn-next/images/base'), 'cached');
            ledOutside(place, name);
            const keys = await kept();
            const before = laidIn(place);
            const told = await uninstalling(place, { keys });

            // When - it is uninstalled
            const [exit, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

            // Then - it says the part, and the home, the app, the items and the folder outside are whole
            expect(exit).not.toBe(0);
            expect(refused).toContain('engine.unremoved');
            expect([laidIn(place), keys.items().length]).toStrictEqual([before, 2]);
        },
    );

    test.each([
        ['the folder of the caches', '.cache', ['.cache/spwn-next']],
        ['the caches', '.cache/spwn-next', ['.cache/spwn-next']],
        [
            'the Library',
            'Library',
            [
                'Library/WebKit/sh.spwn.next',
                'Library/Caches/sh.spwn.next',
                'Library/Preferences/sh.spwn.next.plist',
            ],
        ],
        [
            'the Preferences of the Library',
            'Library/Preferences',
            ['Library/Preferences/sh.spwn.next.plist'],
        ],
        [
            'the preferences of the window',
            'Library/Preferences/sh.spwn.next.plist',
            ['Library/Preferences/sh.spwn.next.plist'],
        ],
        ['the WebKit of the Library', 'Library/WebKit', ['Library/WebKit/sh.spwn.next']],
        ['the Caches of the Library', 'Library/Caches', ['Library/Caches/sh.spwn.next']],
        ['what the window stores', 'Library/WebKit/sh.spwn.next', ['Library/WebKit/sh.spwn.next']],
        ['what the window caches', 'Library/Caches/sh.spwn.next', ['Library/Caches/sh.spwn.next']],
    ])(
        '%s moved behind a link is kept whole and named, and everything else goes',
        async (_, name, spared) => {
            // Given - Spwn installed, a folder of what it can lose led by a link to a folder outside the home
            const place = uninstallable();
            const outside = ledOutside(place, name);
            const before = heldIn(outside);
            const keys = await kept();
            const told = await uninstalling(place, { keys });

            // When - it is uninstalled
            const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

            // Then - the state, the app and the items are gone, and what lies behind the link is whole and named
            const gone = [names(join(place.home, '.local/state')), names(place.apps), keys.items()];
            expect([exit, gone]).toStrictEqual([0, [['other'], ['Other.app'], []]]);
            expect(heldIn(outside)).toStrictEqual(before);
            expect(
                spared.filter((one) => !answered.includes(`{"path":"${place.home}/${one}","why":`)),
            ).toStrictEqual([]);
        },
    );

    test('no link is followed out of the folder of the apps: the app as a link to a folder outside is refused, and nothing is taken away', async () => {
        // Given - Spwn installed, its app a link to a folder outside the folder of the apps
        const place = uninstallable();
        const outside = join(place.root, 'outside');
        lay(join(outside, program), "the owner's program", 0o755);
        rmSync(join(place.apps, app), { force: true, recursive: true });
        symlinkSync(outside, join(place.apps, app));
        const keys = await kept();
        const before = laidIn(place);
        const told = await uninstalling(place, { keys });

        // When - it is uninstalled
        const [exit] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the folder outside, the state and the items are whole
        expect([exit === 0, laidIn(place), keys.items().length]).toStrictEqual([false, before, 2]);
    });
});
