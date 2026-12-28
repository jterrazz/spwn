import { readFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import type { Command, Ran, Runner } from '../../../../system/contract/local.ts';
import { Keys } from '../../../../vault/__tests__/vault/keychain-door.adapter.ts';
import {
    app,
    cleaned,
    closed,
    disksLeft,
    doorOn,
    heldIn,
    kept,
    lay,
    names,
    open,
    program,
    refusingDiscard,
    started,
    toldOf,
    uninstallable,
    uninstalling,
    untouched,
    without,
} from '../../../__tests__/engine/installed.ts';
import { loginOf } from '../../../composition.ts';

afterEach(cleaned);

// value: the programs of this Mac as a proof answers them, each command kept as it was asked.
class Programs implements Runner {
    readonly asked: Command[] = [];
    readonly #answer: (command: Command) => Ran;

    constructor(answer: (command: Command) => Ran = () => ({ errors: '', exit: 0, output: '' })) {
        this.#answer = answer;
    }

    async run(_context: unknown, command: Command): Promise<Ran> {
        this.asked.push(command);
        return await Promise.resolve(this.#answer(command));
    }
}

// value: the engine held open as its life holds it: whether it answers is read from itself.
const holding = {
    answers(): boolean {
        return this.open;
    },
    open: true,
};

describe('uninstall', () => {
    test('testAnUninstallWhileSpwnIsOpenTakesNothing: an uninstall while Spwn is open takes nothing away', async () => {
        // Given - Spwn installed and open
        const place = uninstallable();
        const keys = await kept();
        const told = await uninstalling(place, { keys, process: open });

        // When - it is uninstalled with its word
        const [exit, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it is refused as open, naming the socket the engine answers on, and the apps, the commands and the keychain are as they were
        expect(exit).not.toBe(0);
        expect(refused).toContain(
            `engine.still-open: ${place.home}/.local/state/spwn-next/engine.sock`,
        );
        expect([names(place.apps), names(join(place.home, '.local/bin'))]).toStrictEqual([
            ['Other.app', app],
            ['other', 'spwn-next', 'tool'],
        ]);
        expect([keys.items().length, untouched(keys)]).toStrictEqual([2, true]);
    });

    test('testAnUninstallWhileSpwnIsOpenTakesNothing: a process that answers by its own state, as the life of the engine held open does, is asked as itself', async () => {
        // Given - Spwn installed and open, the process an instance that reads its own field
        const place = uninstallable();
        const told = await uninstalling(place, { keys: await kept(), process: holding });

        // When - it is uninstalled with its word
        const said = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it is refused as open, never broken
        expect(said[2]).toContain(
            `engine.still-open: ${place.home}/.local/state/spwn-next/engine.sock`,
        );
    });

    test('testAnUninstallWhileSpwnIsOpenTakesNothing: with no process said, the program is the engine that answers, and refuses', async () => {
        // Given - Spwn installed, composed with no process
        const place = uninstallable();
        const told = toldOf({
            home: { files: async () => await doorOn(place.root, place.home), path: place.home },
            install: {
                app,
                apps: await doorOn(place.root, place.apps),
                at: '/Applications',
                program,
            },
            started,
        });

        // When - it is uninstalled with its word
        const [exit, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it is refused as open, naming the socket, and the app is there
        expect(exit).not.toBe(0);
        expect(refused).toContain(
            `engine.still-open: ${place.home}/.local/state/spwn-next/engine.sock`,
        );
        expect(names(place.apps)).toStrictEqual(['Other.app', app]);
    });

    test('testAnUninstallIsConfirmedByItsWordTypedAgain: --yes is no word for it, and no word or another word takes nothing away', async () => {
        // Given - Spwn installed and closed
        const place = uninstallable();
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is asked with --yes, with no word, with another word, then with its own
        const refusals = [
            await told('uninstall', '--yes'),
            await told('uninstall'),
            await told('uninstall', '--confirm', 'reset'),
        ].map(([exit, , refused]) => [exit, refused]);
        const before = names(place.apps);
        const [exit] = await told('uninstall', '--confirm', 'uninstall');

        // Then - each refusal took nothing and said what goes and what stays, and the word took the app
        expect(refusals).toStrictEqual([
            [
                2,
                'command.bad-usage: --yes is not an option here. Usage: spwn uninstall [--plan] [--confirm uninstall] [--json]',
            ],
            [
                2,
                'confirmation.word-needed: uninstall: the app of Spwn, its command on PATH, and what it keeps on this Mac: its memory, its log, its caches, what its window keeps, its block in your ssh configuration and its items in the keychain under sh.spwn.next; the disks of your machines and your preferences stay',
            ],
            [2, 'confirmation.mismatch: reset'],
        ]);
        expect([before, exit, names(place.apps)]).toStrictEqual([
            ['Other.app', app],
            0,
            ['Other.app'],
        ]);
    });

    test('testAnUninstallLeavesNothingButWhatIsNotItsOwn: it takes its link, state, app and keychain items, and nothing else; run again it finds nothing', async () => {
        // Given - Spwn installed and closed, beside another program
        const place = uninstallable();
        const keys = await kept();
        const told = await uninstalling(place, { keys });

        // When - it is uninstalled, then uninstalled again
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');
        const [again, answeredAgain] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it took its own parts alone and said the disks; run again it took nothing
        expect([exit, answered]).toStrictEqual([
            0,
            `{"removed":["${place.home}/.local/bin/spwn-next","${place.home}/.local/state/spwn-next","/Applications/Spwn Next.app","keychain: sh.spwn.next"],"left":[${disksLeft(place.home)}]}`,
        ]);
        expect([
            names(place.apps),
            names(join(place.home, '.local/bin')),
            names(join(place.home, '.local/state')),
            readFileSync(join(place.home, '.local/share/spwn-next/vms/dev/disk.img'), 'utf8'),
            keys.items(),
            untouched(keys),
        ]).toStrictEqual([['Other.app'], ['other', 'tool'], ['other'], 'disk', [], true]);
        expect([again, answeredAgain]).toStrictEqual([
            0,
            `{"removed":[],"left":[${disksLeft(place.home)}]}`,
        ]);
    });

    test('testAnUninstallPlanNamesTheSshConfigurationItEdits: the plan names .ssh/config in the home, never in .local', async () => {
        // Given - Spwn installed, over a fleet that takes its block back from the owner's ssh configuration
        const place = uninstallable();
        const told = toldOf(
            {
                home: { files: async () => await doorOn(place.root, place.home), path: place.home },
                install: {
                    app,
                    apps: await doorOn(place.root, place.apps),
                    at: '/Applications',
                    program,
                },
                keychain: await kept(),
                process: closed,
                started,
            },
            {
                fleet: () => ({
                    unled: async () => {
                        await Promise.resolve();
                    },
                }),
            },
        );

        // When - its plan is asked
        const [exit, answered] = await told('engine', 'uninstall', '--plan');

        // Then - the home's ssh configuration is among the writes, and nothing under .local/.ssh
        expect(exit).toBe(0);
        expect(answered).toContain(`"${place.home}/.ssh/config"`);
        expect(answered).not.toContain('.local/.ssh');
    });

    test('testAnUninstallSaysThePartItCouldNotTakeAway: the parts before it are gone, and it stays', async () => {
        // Given - Spwn installed, the folder of the apps refusing to be written
        const place = uninstallable();
        const apps = refusingDiscard(await doorOn(place.root, place.apps));
        const told = await uninstalling(place, { apps, keys: await kept() });

        // When - it is uninstalled
        const [exit, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the app is said, the state before it is gone, and the apps are whole
        expect(exit).not.toBe(0);
        expect(refused).toContain('engine.unremoved: /Applications/Spwn Next.app');
        expect([names(join(place.home, '.local/state')), names(place.apps)]).toStrictEqual([
            ['other'],
            ['Other.app', app],
        ]);
    });

    test.each([
        [
            'a file',
            (at: string) => {
                lay(at, '#!/bin/sh\n', 0o755);
            },
        ],
        [
            'a link elsewhere',
            (at: string) => {
                symlinkSync('/opt/elsewhere/spwn-next', at);
            },
        ],
    ])(
        'testAnUninstallKeepsWhatAnotherPutAtItsCommand: %s at the name of the command is kept, and said',
        async (_, put) => {
            // Given - Spwn installed, with something another put at its command
            const place = uninstallable();
            rmSync(join(place.home, '.local/bin/spwn-next'));
            put(join(place.home, '.local/bin/spwn-next'));
            const told = await uninstalling(place, { keys: await kept() });

            // When - it is uninstalled
            const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

            // Then - it is kept, and said with why
            expect(exit).toBe(0);
            expect(answered).toContain(
                `{"path":"${place.home}/.local/bin/spwn-next","why":"it is no link Spwn made to its app, so it was kept as it is"}`,
            );
            expect(names(join(place.home, '.local/bin'))).toContain('spwn-next');
        },
    );

    test("testAnUninstallForgetsInTheLoginKeychainOfTheHomeNamed: through the door's keychain acts alone, naming that file; a home in part opens none", async () => {
        // Given - a home of the proof and a home named in part, and a door whose keychain holds two items of the service
        const place = uninstallable();
        const said: string[] = [];
        for (const home of [place.home, 'a/home/in/part']) {
            const door = new Keys();
            door.items.set('vault.a', Uint8Array.of(1));
            door.items.set('vault.b', Uint8Array.of(2));
            const told = toldOf({
                home: { files: async () => await doorOn(place.root, place.home), path: home },
                install: {
                    app,
                    apps: await doorOn(place.root, place.apps),
                    at: '/Applications',
                    program,
                },
                login: loginOf(door),
                process: closed,
                started,
            });

            // When - it is uninstalled
            const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');
            said.push(
                JSON.stringify([
                    exit,
                    answered.includes('"keychain: sh.spwn.next"]')
                        ? 'removed'
                        : answered.includes('"path":"keychain: sh.spwn.next"')
                          ? 'left'
                          : 'none',
                    door.asked,
                    door.items.size,
                ]),
            );
        }

        // Then - the whole home's login keychain was forgotten by the door alone; the home in part is refused, and reached none
        const file = join(place.home, 'Library/Keychains/login.keychain-db');
        expect(said).toStrictEqual([
            JSON.stringify([0, 'removed', [{ act: 'forget', path: file }], 0]),
            JSON.stringify([1, 'none', [], 2]),
        ]);
    });

    test("testAnUninstallForgetsSpwnsItemsThroughTheVaultAlone: the vault's keychain holds none after, others' items are whole, and no program ran", async () => {
        // Given - Spwn installed, its keychain beside another service's item, and programs of this Mac that keep what ran
        const place = uninstallable();
        const keys = await kept();
        const mac = new Programs();
        const told = toldOf({
            home: { files: async () => await doorOn(place.root, place.home), path: place.home },
            install: {
                app,
                apps: await doorOn(place.root, place.apps),
                at: '/Applications',
                program,
            },
            keychain: keys,
            process: closed,
            programs: mac,
            started,
        });

        // When - it is uninstalled
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the items went by the vault, the other service's item is whole, and no program ran
        expect([exit, answered.includes('"keychain: sh.spwn.next"]')]).toStrictEqual([0, true]);
        expect([keys.items(), untouched(keys), mac.asked]).toStrictEqual([[], true, []]);
    });

    test('testAnUninstallSaysTheKeychainItemsItLeft: with no keychain, and with one that refuses, the items stay and are said, and the rest is done', async () => {
        // Given - a keychain that refuses
        const refusing = await kept();
        refusing.refusing = true;
        const why =
            '{"path":"keychain: sh.spwn.next","why":"the keychain could not be reached, or did not let them go, so the items Spwn keeps there are left; remove them in Keychain Access"}';
        const outcomes: unknown[] = [];
        for (const keys of [undefined, refusing]) {
            const place = uninstallable();
            const told = await uninstalling(place, keys === undefined ? {} : { keys });

            // When - it is uninstalled
            const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');
            outcomes.push([
                exit,
                answered.includes(why),
                answered.includes('"keychain: sh.spwn.next"]'),
                names(place.apps),
            ]);
        }

        // Then - each said the items left, and took the app; the refusing keychain kept both items and others'
        expect(outcomes).toStrictEqual([
            [0, true, false, ['Other.app']],
            [0, true, false, ['Other.app']],
        ]);
        refusing.refusing = false;
        expect([refusing.items().length, untouched(refusing)]).toStrictEqual([2, true]);
    });

    test('testAnUninstallOnASharedHomeLeavesEveryOtherEntryAsItWas: every other entry of the home keeps its mode, bytes and target', async () => {
        // Given - a real home where Spwn is installed beside other programs' commands, states, settings and caches
        const place = uninstallable();
        const { apps } = place;
        rmSync(join(place.home, '.local/bin/spwn-next'));
        symlinkSync(`${apps}/${app}/${program}`, join(place.home, '.local/bin/spwn-next'));
        lay(join(place.home, '.config/other/settings.yaml'), 'theirs', 0o644);
        lay(join(place.home, '.cache/other/blob'), 'cached', 0o600);
        lay(join(place.home, '.ssh/config'), 'Host *\n', 0o600);
        lay(join(place.home, '.local/state/spwn-next-other/kept'), 'a neighbour named alike');
        lay(join(place.home, '.local/state/.other.spwn-0123456789abcdef/kept'), "another's");
        const before = [heldIn(place.home), heldIn(place.apps)];
        const told = await uninstalling(place, { at: apps, keys: await kept() });

        // When - it is uninstalled
        const [exit] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - only Spwn's link, state and app are gone, and every other entry is as it was
        expect(exit).toBe(0);
        expect([heldIn(place.home), heldIn(place.apps)]).toStrictEqual([
            without(before[0] ?? new Map(), '.local/bin/spwn-next', '.local/state/spwn-next'),
            without(before[1] ?? new Map(), app),
        ]);
    });
});
