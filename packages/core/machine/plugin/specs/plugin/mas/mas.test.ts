import { settled } from '@spwn/test/double';

import { updatesOf, withDocuments } from '../../../../../extension/filed.ts';
import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    background,
    recordedOutput,
    recording,
} from '../../../../../kernel/confirmation/context.ts';
import { confine, escalates } from '../../../__tests__/plugin/bench.ts';
import { Shelf } from '../../../__tests__/plugin/shelf.adapter.ts';
import { following, inWorld, planOf, readers } from '../../../__tests__/plugin/store.ts';
import { rootOf } from '../../../__tests__/plugin/sudo.adapter.ts';
import { World } from '../../../__tests__/plugin/world.adapter.ts';
import type { System } from '../../../__tests__/plugin/world.adapter.ts';
import { composed } from '../../../composition.ts';
import { mas } from '../../../internal/domain/providers/mas.ts';

const context = background();

// value: Final Cut Pro, an app of the App Store by its id, and Logic Pro, which needs mas's plugin as the store's do.
const library = {
    beside: new Map([
        [
            '@fleet/fcp',
            "kind: plugin\nsummary: 'An editor.'\napp:\n    install:\n        mas: '424389933'\n",
        ],
        [
            '@fleet/logic',
            "kind: plugin\nsummary: 'A studio.'\nrequires:\n    - '@spwn/mas'\napp:\n    install:\n        mas: '634148309'\n",
        ],
        [
            '@fleet/after',
            "kind: plugin\nsummary: 'A studio after an editor.'\nrequires:\n    - '@fleet/fcp'\napp:\n    install:\n        mas: '634148309'\n",
        ],
        [
            '@fleet/named',
            "kind: plugin\nsummary: 'A name.'\napp:\n    install:\n        mas: 'Final Cut Pro'\n",
        ],
    ]),
    store: true,
};

// value: a machine of the world named dev with the store and the App Store's apps beside it, holding what is given.
function world(os: System, holds: readonly string[]): ReturnType<typeof inWorld> {
    const made = inWorld(os, library);
    for (const one of holds) {
        made.held.add(one);
    }
    return made;
}

function doesOf(answered: string): readonly string[] {
    return [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)].map((one) => one.groups?.does ?? '');
}

// value: the ids mas was told to install, in order, as root, through the shell that hands its errors to its output.
function installs(dev: World): readonly string[] {
    return dev.ran.flatMap((line) => {
        const read =
            /^\/bin\/sh -c (?:PATH=\S+; export PATH; exec mas "\$@" 2>&1 mas|exec "\$0" "\$@" 2>&1 \/opt\/homebrew\/bin\/mas) install (?<id>\d+)$/u.exec(
                line,
            )?.groups;
        return read?.id === undefined ? [] : [read.id];
    });
}

// value: root in a guest of the world, as `sudo -n` gives it, each authorization it gave kept: the admin steps it was
// asked for, by what they do.
function counted(): {
    readonly root: typeof rootOf;
    readonly authorized: (readonly string[])[];
} {
    const authorized: (readonly string[])[] = [];
    const root: typeof rootOf = async (reaching, machine) => {
        const port = await rootOf(reaching, machine);
        return {
            authorize: async (asked, admin) => {
                authorized.push(admin.map((step) => step.does));
                return await port.authorize(asked, admin);
            },
        };
    };
    return { authorized, root };
}

function digestOf(answered: string): string {
    return /"digest":"(?<digest>[^"]*)"/u.exec(answered)?.groups?.digest ?? '';
}

// value: a plugin planned on dev, then installed under that plan's digest, named again.
async function installed(dev: World, plugin: string): Promise<readonly [number, string, string]> {
    const [, plan] = await planOf(dev, plugin);
    const [exit, answered, refused] = await dev.command(
        'plugins',
        'install',
        '--on',
        'dev',
        plugin,
        '--seen',
        digestOf(plan),
        '--confirm',
        plugin,
    );
    return [exit, answered, refused];
}

describe('mas', () => {
    afterEach(settled);

    // invariant: an app of the App Store is installed by mas, as root, by its id, at the version the App Store answers
    // now, once an account is signed in; the record keeps the App Store as its manager and that version.
    test('on a Mac signed in to the App Store, an app is installed by its id at the version the App Store answers', async () => {
        // Given - a Mac of the world that holds mas, signed in
        const dev = world('macos', ['mas', 'mas-account']);

        // When - Final Cut Pro is planned, then installed
        const [planExit, plan] = await planOf(dev, '@fleet/fcp');
        const [exit, answered, refused] = await installed(dev, '@fleet/fcp');

        // Then - one step of the App Store, as root, and the app is on the Mac at 11.1
        expect([planExit, doesOf(plan)]).toStrictEqual([
            0,
            [
                'install the app 424389933 (11.1) of the App Store for @fleet/fcp, by /opt/homebrew/bin/mas',
            ],
        ]);
        expect([exit, refused, doesOf(answered)]).toStrictEqual([
            0,
            '',
            [
                'install the app 424389933 (11.1) of the App Store for @fleet/fcp, by /opt/homebrew/bin/mas',
            ],
        ]);
        expect(installs(dev)).toStrictEqual(['424389933']);
        expect(dev.held.has('mas-app:424389933@11.1')).toBe(true);
    });

    // invariant: mas 7 installs as root alone, and asked as the user starts sudo itself (`AppStoreAction.apps`): its step
    // is an admin step, named as one in the plan and run through the plan's one authorization, never as the user.
    test('by day, an install of the App Store is an admin step of the plan, run through its one authorization', async () => {
        // Given - a Mac signed in to the App Store, whose root counts each authorization it gives
        const { authorized, root } = counted();
        const { part } = composed({
            confine,
            escalates,
            ...readers(library),
            pack: async () => await Promise.resolve([new Uint8Array(), false] as const),
            root,
            shelf: new Shelf(),
        });
        const dev = new World('dev', part, 'macos');
        dev.held.add('mas');
        dev.held.add('mas-account');

        // When - Final Cut Pro is planned, then installed under that plan's digest
        const [, plan] = await planOf(dev, '@fleet/fcp');
        const [exit, , refused] = await installed(dev, '@fleet/fcp');

        // Then - the plan names the step as root, one authorization was asked for it, and mas ran as root
        expect(plan).toContain('"root":true');
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(authorized).toStrictEqual([
            [
                '@fleet/fcp: install the app 424389933 (11.1) of the App Store for @fleet/fcp, by /opt/homebrew/bin/mas',
            ],
        ]);
        expect(installs(dev)).toStrictEqual(['424389933']);
    });

    // invariant: root runs the very mas the plan names: its absolute path, read as the user in the folders root looks
    // in, is in the plan and its digest, and root runs that path and never looks for mas; a mas not found as an
    // absolute path refuses the plan before anything runs.
    test('an install of the App Store names mas by the absolute path root runs, and a mas found as no path refuses', async () => {
        // Given - Macs signed in whose root finds mas on Apple silicon, on Intel, and as a word that is no path
        const dev = world('macos', ['mas', 'mas-account']);
        const intel = world('macos', ['mas', 'mas-account', 'mas-intel']);
        const unplaced = world('macos', ['mas', 'mas-account', 'mas-unplaced']);

        // When - Final Cut Pro is planned on each, then installed on the first
        const [, plan] = await planOf(dev, '@fleet/fcp');
        const [, onIntel] = await planOf(intel, '@fleet/fcp');
        const [exit] = await installed(dev, '@fleet/fcp');
        const [unplacedExit, , unplacedRefused] = await planOf(unplaced, '@fleet/fcp');

        // Then - each plan names its mas, and so do their digests; root ran that path; the other refused, and ran nothing
        expect([doesOf(plan), doesOf(onIntel)]).toStrictEqual([
            [
                'install the app 424389933 (11.1) of the App Store for @fleet/fcp, by /opt/homebrew/bin/mas',
            ],
            [
                'install the app 424389933 (11.1) of the App Store for @fleet/fcp, by /usr/local/bin/mas',
            ],
        ]);
        expect(digestOf(plan)).not.toBe(digestOf(onIntel));
        expect([
            exit,
            dev.ran.includes(
                '/bin/sh -c exec "$0" "$@" 2>&1 /opt/homebrew/bin/mas install 424389933',
            ),
            unplacedExit,
            unplacedRefused.split(':')[0],
            installs(unplaced),
        ]).toStrictEqual([0, true, 1, 'plugins.no-program', []]);
    });

    // invariant: the night takes no admin step: the key `plugins` plans an app of the App Store as one, and
    // carried with no right given, mas is never told to install it.
    test('at night, an install of the App Store is an admin step, and mas is never told to install', async () => {
        // Given - a Mac signed in to the App Store, following a file that names Final Cut Pro
        const dev = world('macos', ['mas', 'mas-account']);
        const key = (dev.part.keys ?? []).find((one) => one.name === 'plugins');

        // When - the key is prepared and carried with the word withheld, no right given
        const night = withheld(withDocuments(context, new Map(), new Map()));
        const prepared = await key?.prepare?.(night, dev, JSON.stringify(['@fleet/fcp']), []);
        const [ran] = (await prepared?.carry?.(night, async () => {
            await Promise.resolve();
            throw new Error('the night gives no right');
        })) ?? [[]];

        // Then - its one step is an admin step, nothing ran, and mas was never told to install
        expect((prepared?.steps ?? []).map((step) => step.root())).toStrictEqual([true]);
        expect([ran.length, installs(dev)]).toStrictEqual([0, []]);
        expect(dev.ran.some((line) => line.includes('mas install'))).toBe(false);
    });

    // invariant: mas signs into nothing: an App Store whose `mas account` says it is signed out, as macOS 11 and older
    // answer, refuses the plan, `plugins.signed-out`, before any step runs, with the words that sign in by hand.
    test('on a Mac whose mas account says it is signed out, the plan is refused before anything runs, and says so', async () => {
        // Given - a Mac of the world on macOS 11 that holds mas, signed out
        const dev = world('macos', ['mas', 'mas-macos-11']);

        // When - Final Cut Pro is planned
        const [exit, , refused] = await planOf(dev, '@fleet/fcp');

        // Then - refused: nobody is signed in, and nothing was installed
        expect(exit).toBe(2);
        expect(refused).toContain('plugins.signed-out');
        expect(refused).toContain('no account is signed in to the App Store on dev');
        expect(installs(dev)).toStrictEqual([]);
    });

    // invariant: from macOS 12 `mas account` cannot answer (mas-cli issue #417): the account is unknown, the plan goes
    // ahead, and the install mas fails signed out is `plugins.signed-out` with the words that sign in by hand, never a
    // bare failed step; nothing after it runs.
    test('on a Mac whose mas account cannot answer, signed out, the install that fails says so, and nothing after it runs', async () => {
        // Given - a Mac of the world on macOS 12 or later that holds mas, signed out
        const dev = world('macos', ['mas']);

        // When - Logic Pro, which requires Final Cut Pro here, is planned, then installed
        const [planExit, plan] = await planOf(dev, '@fleet/after');
        const [exit, , refused] = await installed(dev, '@fleet/after');

        // Then - planned whole, then refused at Final Cut Pro as signed out, and Logic Pro never asked of mas
        expect([planExit, doesOf(plan).length, exit === 0]).toStrictEqual([0, 2, false]);
        expect(refused).toContain('plugins.signed-out');
        expect(refused).toContain('no account is signed in to the App Store on dev');
        expect(refused).not.toContain('plugins.step-failed');
        expect([
            installs(dev),
            [...dev.held].filter((one) => one.startsWith('mas-app:')),
        ]).toStrictEqual([['424389933'], []]);
    });

    // invariant: an install mas fails for another reason than the account stays the step's own failure.
    test('on a Mac signed in, an install mas fails for another reason is a failed step, not signed out', async () => {
        // Given - a Mac of the world signed in, whose App Store refuses Final Cut Pro over the network
        const dev = world('macos', ['mas', 'mas-account', 'mas-offline']);

        // When - Final Cut Pro is planned, then installed
        dev.commandContext = recording(context);
        const [exit, , refused] = await installed(dev, '@fleet/fcp');

        // Then - the step failed, and it says nothing of an account
        expect(exit).not.toBe(0);
        expect(recordedOutput(dev.commandContext)).toBe(
            'Error: Download request failed: The network connection was lost.\n',
        );
        expect(refused).toContain('plugins.step-failed');
        expect(refused).not.toContain('plugins.signed-out');
    });

    // invariant: the App Store is asked for an app by its id alone: a name, which mas would search, is refused.
    test('an app named to the App Store by its name, not its id, is refused before mas is asked', async () => {
        // Given - a Mac of the world that holds mas, signed in
        const dev = world('macos', ['mas', 'mas-account']);

        // When - the plugin that names the app by its name is planned
        const [exit, , refused] = await planOf(dev, '@fleet/named');

        // Then - refused, and mas was never asked for that name
        expect(exit).toBe(2);
        expect(refused).toContain('plugins.no-such-package');
        expect(dev.ran.some((line) => line.includes('Final Cut Pro'))).toBe(false);
    });

    // invariant: an app that requires mas's plugin, on a Mac whose Homebrew holds no mas, brings mas by Homebrew in the
    // same plan, and asks the App Store for the app once mas is installed.
    test('on a Mac with no mas, the plan brings mas by Homebrew first, then asks the App Store once it is there', async () => {
        // Given - a Mac of the world with Homebrew and no mas
        const dev = world('macos', ['mas-account']);

        // When - Logic Pro is planned
        const [exit, plan, refused] = await planOf(dev, '@fleet/logic');

        // Then - mas by Homebrew, then Logic Pro by the App Store, checked once mas is installed
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(doesOf(plan).map((does) => does.replace(/ \([^)]*\)/u, ''))).toStrictEqual([
            'install the formula mas for @spwn/mas',
            'install the app 634148309 of the App Store for @fleet/logic, checked once the App Store is installed',
        ]);
    });

    // invariant: mas runs on macOS alone: on an Ubuntu an app of the App Store has no way.
    test('on an Ubuntu, an app of the App Store has no way', async () => {
        // Given - an Ubuntu of the world
        const dev = world('linux', []);

        // When - Final Cut Pro is planned
        const [exit, , refused] = await planOf(dev, '@fleet/fcp');

        // Then - refused: nothing installs it there
        expect(exit).toBe(2);
        expect(refused).not.toBe('');
    });

    // invariant: mas keeps no record, so the shape of the memory never moves for it: an app it installed is seen on the
    // Mac by `mas list`, as an app Bun, uv or mise installed is seen by their own lists.
    test('an app the App Store installed keeps no record, and is seen by what mas lists', async () => {
        // Given - a Mac signed in, following a file that names Final Cut Pro, installed
        const shelf = new Shelf();
        const { part, standing } = composed({
            confine,
            declared: following({ plugins: '["@fleet/fcp"]' }),
            escalates,
            ...readers(library),
            pack: async () => await Promise.resolve([new Uint8Array(), false] as const),
            root: rootOf,
            shelf,
        });
        const dev = new World('dev', part, 'macos');
        dev.held.add('mas');
        dev.held.add('mas-account');
        const [exit] = await installed(dev, '@fleet/fcp');

        // When - its apps are read
        const read = await standing(context, dev);

        // Then - no record on the shelf, and the app seen where the App Store put it
        const rows = await shelf.rows(context);
        expect([exit, rows.size]).toStrictEqual([0, 0]);
        expect(read).toStrictEqual([
            {
                named: true,
                picks: { manager: 'mas', pkg: '424389933' },
                plugin: '@fleet/fcp',
                seen: true,
            },
        ]);
    });

    // invariant: an app of the App Store follows the App Store's own updates: mas says no app behind and has no update
    // step, so the update of the key `plugins` moves none, by day as at night, whatever version the App Store holds
    // now.
    test('an app of the App Store follows the App Store’s own updates: mas says none behind, and the update moves none', async () => {
        // Given - a Mac signed in, Final Cut Pro installed, then the App Store holding a newer version of it
        const { part } = composed({
            confine,
            declared: following({ plugins: '["@fleet/fcp"]' }),
            escalates,
            ...readers(library),
            pack: async () => await Promise.resolve([new Uint8Array(), false] as const),
            root: rootOf,
            shelf: new Shelf(),
        });
        const dev = new World('dev', part, 'macos');
        dev.held.add('mas');
        dev.held.add('mas-account');
        const [exit] = await installed(dev, '@fleet/fcp');
        dev.held.add('mas-store:424389933@11.2');

        // When - the update the key `plugins` carries out is planned
        const key = (part.keys ?? []).find((one) => one.name === 'plugins');
        const moves = key === undefined ? undefined : updatesOf(key);
        const plan = await moves?.(context, dev);

        // Then - mas can say nothing behind and names no update, and the update moves nothing of the App Store
        expect([exit, mas.can.behind, mas.update]).toStrictEqual([0, false, undefined]);
        expect(plan?.steps ?? []).toStrictEqual([]);
    });
});
