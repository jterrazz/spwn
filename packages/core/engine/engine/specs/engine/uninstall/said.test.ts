import { mkdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import {
    app,
    cleaned,
    closed,
    doorOn,
    heldIn,
    kept,
    lay,
    names,
    program,
    started,
    toldOf,
    uninstallable,
    uninstalling,
    untouched,
} from '../../../__tests__/engine/installed.ts';

afterEach(cleaned);

// value: what an uninstall answered, read as the document it is: what it removed and what it left, each by its path.
function read(answered: string): {
    readonly left: readonly string[];
    readonly removed: readonly string[];
} {
    const removed = /"removed":\[(?<list>[^\]]*)\]/u.exec(answered)?.groups?.list ?? '';
    return {
        left: [...answered.matchAll(/"path":"(?<path>[^"]*)"/gu)].map(
            (one) => one.groups?.path ?? '',
        ),
        removed: removed === '' ? [] : removed.slice(1, -1).split('","'),
    };
}

describe('said', () => {
    test('what lies at the name of the disks or of the preferences is said left whatever it is, a link included, and never followed', async () => {
        // Given - Spwn installed, its disks and its preferences each a link to a folder outside the home
        const place = uninstallable();
        const outside = join(place.root, 'outside');
        lay(join(outside, 'disks/disk.img'), 'disk');
        lay(join(outside, 'prefs/settings.yaml'), 'mine');
        rmSync(join(place.home, '.local/share/spwn-next'), { force: true, recursive: true });
        symlinkSync(join(outside, 'disks'), join(place.home, '.local/share/spwn-next'));
        mkdirSync(join(place.home, '.config'), { recursive: true });
        symlinkSync(join(outside, 'prefs'), join(place.home, '.config/spwn-next'));
        const before = heldIn(outside);
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is uninstalled
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - both are said left by their path, and what they point to is as it was
        expect(exit).toBe(0);
        expect(read(answered).left).toStrictEqual([
            `${place.home}/.local/share/spwn-next`,
            `${place.home}/.config/spwn-next`,
        ]);
        expect(heldIn(outside)).toStrictEqual(before);
    });

    test('a plain file at the name of the state or of the app is said left, and kept as it is', async () => {
        // Given - Spwn installed, with a plain file where its state and its app should be
        const place = uninstallable();
        rmSync(join(place.home, '.local/state/spwn-next'), { force: true, recursive: true });
        lay(join(place.home, '.local/state/spwn-next'), 'not a folder');
        rmSync(join(place.apps, app), { force: true, recursive: true });
        lay(join(place.apps, app), 'not a folder');
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is uninstalled
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - each is said left by its path, and neither is taken
        expect(exit).toBe(0);
        expect(read(answered).left).toStrictEqual([
            `${place.home}/.local/state/spwn-next`,
            `${place.home}/.local/share/spwn-next`,
            `/Applications/${app}`,
        ]);
        expect(readFileSync(join(place.home, '.local/state/spwn-next'), 'utf8')).toBe(
            'not a folder',
        );
        expect(names(place.apps)).toContain(app);
    });

    test('the plan of a home that is the root names its parts from the root, never from a doubled slash', async () => {
        // Given - Spwn installed, its home the root of the machine, which nothing reads for a plan
        const told = toldOf({
            home: {
                files: async () => {
                    await Promise.resolve();
                    throw new Error('a plan reads nothing');
                },
                path: '/',
            },
            process: closed,
            started,
        });

        // When - its plan is asked
        const [exit, answered] = await told('engine', 'uninstall', '--plan');

        // Then - the state and the caches are named from the root
        expect(exit).toBe(0);
        expect(answered).toContain('"/.local/state/spwn-next"');
        expect(answered).toContain('"/.cache/spwn-next"');
        expect(answered).toContain(
            '"/Library/WebKit/sh.spwn.next","/Library/Caches/sh.spwn.next","/Library/Preferences/sh.spwn.next.plist"',
        );
        expect(answered).not.toContain('//');
    });

    test('a command link kept is said left and never said removed', async () => {
        // Given - Spwn installed, with a link elsewhere at the name of its command
        const place = uninstallable();
        rmSync(join(place.home, '.local/bin/spwn-next'));
        symlinkSync('/opt/elsewhere/spwn-next', join(place.home, '.local/bin/spwn-next'));
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is uninstalled
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it is among what is left, and not among what is removed
        const said = read(answered);
        expect(exit).toBe(0);
        expect(said.left).toContain(`${place.home}/.local/bin/spwn-next`);
        expect(said.removed.filter((path) => path.includes('.local/bin'))).toStrictEqual([]);
    });

    test('a home that is itself a link is refused, and nothing is taken away', async () => {
        // Given - Spwn installed, and its home named by a link to the folder that holds it
        const place = uninstallable();
        const linked = join(place.root, 'home-link');
        symlinkSync(place.home, linked);
        const keys = await kept();
        const before = [heldIn(place.home), heldIn(place.apps)];
        const told = toldOf({
            home: {
                files: async () => await doorOn(place.root, linked),
                parent: async () => await doorOn(place.root, place.root),
                path: linked,
            },
            install: {
                app,
                apps: await doorOn(place.root, place.apps),
                at: '/Applications',
                program,
            },
            keychain: keys,
            process: closed,
            started,
        });

        // When - it is uninstalled
        const [exit, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it is refused, and the home, the apps and the keychain are as they were
        expect(exit).not.toBe(0);
        expect(refused).toContain(`engine.unremoved: ${linked}`);
        expect([heldIn(place.home), heldIn(place.apps)]).toStrictEqual(before);
        expect([keys.items().length, untouched(keys)]).toStrictEqual([2, true]);
    });

    test('a folder of the apps that is itself a link is refused, and nothing is taken away', async () => {
        // Given - Spwn installed, and its folder of the apps named by a link to the folder that holds it
        const place = uninstallable();
        const linked = join(place.root, 'apps-link');
        symlinkSync(place.apps, linked);
        const keys = await kept();
        const before = [heldIn(place.home), heldIn(place.apps)];
        const told = toldOf({
            home: { files: async () => await doorOn(place.root, place.home), path: place.home },
            install: {
                app,
                apps: await doorOn(place.root, linked),
                at: linked,
                parent: await doorOn(place.root, place.root),
                program,
            },
            keychain: keys,
            process: closed,
            started,
        });

        // When - it is uninstalled
        const [exit, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it is refused, and the home, the apps and the keychain are as they were
        expect(exit).not.toBe(0);
        expect(refused).toContain(`engine.unremoved: ${linked}`);
        expect([heldIn(place.home), heldIn(place.apps)]).toStrictEqual(before);
        expect([keys.items().length, untouched(keys)]).toStrictEqual([2, true]);
    });

    test('a home named in part is refused, and nothing is taken away', async () => {
        // Given - Spwn installed, its home handed as a path that is no whole path written clean
        const place = uninstallable();
        const keys = await kept();
        const before = [heldIn(place.home), heldIn(place.apps)];
        const told = toldOf({
            home: {
                files: async () => await doorOn(place.root, place.home),
                path: 'a/home/in/part',
            },
            install: {
                app,
                apps: await doorOn(place.root, place.apps),
                at: '/Applications',
                program,
            },
            keychain: keys,
            process: closed,
            started,
        });

        // When - it is uninstalled
        const [exit, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it is refused by its path, and nothing of the home, the apps or the keychain went
        expect(exit).not.toBe(0);
        expect(refused).toContain('engine.unremoved: a/home/in/part');
        expect([heldIn(place.home), heldIn(place.apps)]).toStrictEqual(before);
        expect([keys.items().length, untouched(keys)]).toStrictEqual([2, true]);
    });

    test('a block of the ssh configuration that cannot be taken back is said left, and the rest goes', async () => {
        // Given - Spwn installed, over a fleet whose taking back of its block fails
        const place = uninstallable();
        const keys = await kept();
        const told = toldOf(
            {
                home: { files: async () => await doorOn(place.root, place.home), path: place.home },
                install: {
                    app,
                    apps: await doorOn(place.root, place.apps),
                    at: '/Applications',
                    program,
                },
                keychain: keys,
                process: closed,
                started,
            },
            {
                fleet: () => ({
                    unled: async () => {
                        await Promise.resolve();
                        throw new Error('the configuration is not ours');
                    },
                }),
            },
        );

        // When - it is uninstalled
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the block is said left by its place, and the app, the state and the keychain's items are gone
        const said = read(answered);
        expect([
            exit,
            said.left.includes('~/.ssh/config: the block of spwn ssh'),
            said.removed.includes(`${place.home}/.local/state/spwn-next`),
            said.removed.includes(`/Applications/${app}`),
        ]).toStrictEqual([0, true, true, true]);
        expect([keys.items().length, names(place.apps)]).toStrictEqual([0, ['Other.app']]);
    });
});
