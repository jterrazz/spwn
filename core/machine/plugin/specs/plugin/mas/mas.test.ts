import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { composed } from '../../../composition.ts';
import { confine, escalates } from '../__setup__/bench.ts';
import { Shelf } from '../__setup__/shelf.adapter.ts';
import { following, inWorld, planOf, readers } from '../__setup__/store.ts';
import { rootOf } from '../__setup__/sudo.adapter.ts';
import { World } from '../__setup__/world.adapter.ts';
import type { System } from '../__setup__/world.adapter.ts';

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

// value: the ids mas was told to install, in order, through the shell that hands its errors to its output.
function installs(dev: World): readonly string[] {
    return dev.ran.flatMap((line) => {
        const read = /^\/bin\/sh -c exec mas "\$@" 2>&1 mas install (?<id>\d+)$/u.exec(
            line,
        )?.groups;
        return read?.id === undefined ? [] : [read.id];
    });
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

    // invariant: an app of the App Store is installed by mas, as the user, by its id, at the version the App Store
    // answers now, once an account is signed in; the record keeps the App Store as its manager and that version.
    test('on a Mac signed in to the App Store, an app is installed by its id at the version the App Store answers', async () => {
        // Given - a Mac of the world that holds mas, signed in
        const dev = world('macos', ['mas', 'mas-account']);

        // When - Final Cut Pro is planned, then installed
        const [planExit, plan] = await planOf(dev, '@fleet/fcp');
        const [exit, answered, refused] = await installed(dev, '@fleet/fcp');

        // Then - one step of the App Store, as the user, and the app is on the Mac at 11.1
        expect([planExit, doesOf(plan)]).toStrictEqual([
            0,
            ['install the app 424389933 (11.1) of the App Store for @fleet/fcp'],
        ]);
        expect([exit, refused, doesOf(answered)]).toStrictEqual([
            0,
            '',
            ['install the app 424389933 (11.1) of the App Store for @fleet/fcp'],
        ]);
        expect(installs(dev)).toStrictEqual(['424389933']);
        expect(dev.held.has('mas-app:424389933@11.1')).toBe(true);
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
        const [exit, , refused] = await installed(dev, '@fleet/fcp');

        // Then - the step failed, and it says nothing of an account
        expect(exit).not.toBe(0);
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
});
