import { settled } from '@spwn/test/double';

import { updatesOf } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, removal, updating } from '../../../__tests__/plugin/asked.ts';
import { following, inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import type { World } from '../../../__tests__/plugin/world.adapter.ts';
import { changed, planned } from '../../../contract/documents.ts';

const plugin = '@fleet/say';
const other = '@fleet/tell';
const night = withheld(background());
const gives = 'To give it to Spwn, run `bun remove -g cowsay`, then apply';
const seen = `${plugin}: left cowsay, it is on the machine, and Spwn does not know who installed it. To update it yourself, run \`bun add -g cowsay@latest\`. ${gives}`;
const apart = `${plugin}: left cowsay, the global packages of its manager and the files it keeps of them do not agree, so an update could touch the others`;
const unheard = `${plugin}: Bun could not read cowsay from its registry`;
const crowded = `${plugin}: left cowsay, a command of the new version is already there as something else`;

// value: an Ubuntu that holds Bun and what is given, and follows a file naming a plugin of one package of Bun, whose
// command has the package's name.
function ubuntu(...marks: readonly string[]) {
    const manifest = "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        bun: cowsay\n";
    const said = '{"name":"cowsay","version":"1.0.0","bin":{"cowsay":"cli.js"}}\n';
    const dev = inWorld(
        'linux',
        { beside: new Map([plugin, other].map((name) => [name, manifest] as const)), store: true },
        new Map(),
        following({ plugins: JSON.stringify([plugin]) }),
    );
    dev.registry.set('cowsay', said);
    for (const mark of ['bun', ...marks]) {
        dev.held.add(mark);
    }
    return dev;
}

// value: the root's word in a night: never given.
async function noRoot(): Promise<never> {
    return await Promise.reject(new Error('the night asks no root'));
}

// value: each command that changed a package of Bun.
function acts(dev: World): readonly string[] {
    return dev.ran.filter((line) => /^bun (?:add|remove|update) /u.test(line));
}

// value: the night's plan of the file the machine follows.
async function nightly(dev: ReturnType<typeof ubuntu>) {
    const moves = (dev.part.keys ?? []).find((one) => one.name === 'plugins');
    return moves === undefined ? undefined : await updatesOf(moves)?.(night, dev);
}

// value: the same machine once Spwn installed the package, now behind the registry, its trace empty.
async function installed() {
    const dev = ubuntu();
    const [exit] = await dev.command(...installing(plugin));
    const rows = await dev.shelf.rows(background());
    const [[key, row] = ['', '']] = rows;
    dev.shelf.lay(key, row.replace('"version":"1.0.0"', '"version":"0.9.0"'));
    dev.ran.splice(0);
    return { dev, exit, row };
}

function noticesOf(output: string): readonly string[] | undefined {
    return strict(output, changed).notices;
}

afterEach(settled);

describe('bun', () => {
    test('a package Spwn installs has a receipt, is updated, then removed', async () => {
        // Given - a package installed by Spwn, behind the registry
        const { dev, exit, row } = await installed();

        // When - it is updated, then removed
        const [updated] = await dev.command(...updating(plugin));
        const [removed] = await dev.command(...removal(plugin));

        // Then - each ran one command, and nothing is left
        expect([exit, updated, removed]).toStrictEqual([0, 0, 0]);
        expect(row).toContain('"receipts":[{');
        expect(acts(dev)).toStrictEqual(['bun add -g cowsay@1.0.0', 'bun remove -g cowsay']);
        expect([
            dev.held.has('bun:cowsay@1.0.0'),
            await dev.shelf.rows(background()),
        ]).toStrictEqual([false, new Map()]);
    });

    test('a night updates the package Spwn installed, and the next has nothing to do', async () => {
        // Given - the same package, behind
        const { dev } = await installed();

        // When - two nights pass
        const plan = await nightly(dev);
        const carried = await plan?.carry?.(night, noRoot);
        const next = await nightly(dev);

        // Then - one command, and no word
        expect([carried?.[0].length, carried?.[1], acts(dev)]).toStrictEqual([
            1,
            undefined,
            ['bun add -g cowsay@1.0.0'],
        ]);
        expect([next?.steps, next?.notices]).toStrictEqual([[], undefined]);
    });

    test('a copy its owner put in its place is never updated or removed', async () => {
        // Given - the package installed again by hand, at the same version
        const { dev } = await installed();
        dev.held.delete('bun:cowsay@1.0.0');
        dev.held.add('bun:cowsay@1.0.0');

        // When - the night looks, then the person updates and removes it
        const plan = await nightly(dev);
        const [updated, first] = await dev.command(...updating(plugin));
        const [removed, second] = await dev.command(...removal(plugin));

        // Then - it is left and said each time, and no command of Bun changed it
        const why = `${plugin}: left cowsay, the installed copy changed`;
        expect([plan?.steps, plan?.notices]).toStrictEqual([[], [`${why}. ${gives}`]]);
        expect([updated, noticesOf(first)]).toStrictEqual([0, [`${why}. ${gives}`]]);
        expect([removed, noticesOf(second)]).toStrictEqual([0, [why]]);
        expect([acts(dev), dev.held.has('bun:cowsay@1.0.0')]).toStrictEqual([[], true]);
    });

    // invariant: a package that was there before is nobody's that Spwn knows: no step, no record, one notice, exit 0.
    test('a package there before is left by the plan, the apply, the update, the removal and the night', async () => {
        // Given - a package the owner installed with Bun
        const dev = ubuntu('bun:cowsay@1.0.0');

        // When - it is planned, installed, updated, removed by its name, then a night plans
        const [exit, output] = await planOf(dev, plugin);
        const answers = [
            await dev.command(...installing(plugin)),
            await dev.command(...updating(plugin)),
            await dev.command(...removal(plugin)),
        ];
        const plan = await nightly(dev);

        // Then - each says it is left, and neither Bun nor the memory was touched
        const { notices, steps } = strict(output, planned);
        const stays = `${plugin}: left cowsay, it is on the machine, and Spwn does not know who installed it. To remove it yourself, run \`bun remove -g cowsay\``;
        expect([exit, steps, notices]).toStrictEqual([0, [], [seen]]);
        expect(answers.map(([code, said]) => [code, noticesOf(said)])).toStrictEqual([
            [0, [seen]],
            [0, [seen]],
            [0, [stays]],
        ]);
        expect([plan?.steps, plan?.notices]).toStrictEqual([[], [seen]]);
        expect([acts(dev), await dev.shelf.rows(background())]).toStrictEqual([[], new Map()]);
    });

    // invariant: Bun links a command over whatever holds its name, with exit 0: Spwn looks first, and runs nothing.
    test('a command of that name already there refuses the install before Bun runs', async () => {
        // Given - a program of the owner named as the package's command
        const dev = ubuntu('bun-command:cowsay');

        // When - the plugin is installed
        const [exit, , error] = await dev.command(...installing(plugin));

        // Then - the refusal names the command, and Bun ran nothing
        expect([exit === 0, acts(dev)]).toStrictEqual([false, []]);
        expect(error).toContain(
            'nothing was installed for cowsay, because the command cowsay is already there as something else, and bun would replace it',
        );
    });

    test('a command taken since the install leaves the package on an update, and says so', async () => {
        // Given - Spwn's package, whose command another program now holds
        const { dev } = await installed();
        dev.held.add('bun-command:cowsay');

        // When - the person updates it, then a night plans
        const [updated, said] = await dev.command(...updating(plugin));
        const plan = await nightly(dev);

        // Then - both leave it, and Bun ran nothing
        expect([updated, noticesOf(said)]).toStrictEqual([0, [crowded]]);
        expect([plan?.steps, plan?.notices, acts(dev)]).toStrictEqual([[], [crowded], []]);
    });

    // invariant: with its own files missing or apart, a command of Bun removes or moves the packages beside the one it
    // is asked for (Bun 1.5.0): an update leaves everything, a removal and an install are refused.
    test.each(['bun-no-file', 'bun-asks:left-pad'])(
        'global files that do not agree (%s) stop every command of Bun',
        async (mark) => {
            // Given - Spwn's package, and Bun's files that no longer say the same
            const { dev } = await installed();
            dev.held.add(mark);

            // When - the package is updated, planned at night, then removed
            const [updated, said] = await dev.command(...updating(plugin));
            const plan = await nightly(dev);
            const [removed, , error] = await dev.command(...removal(plugin));

            // Then - the update and the night leave it, the removal is refused, and Bun ran nothing
            expect([updated, noticesOf(said)]).toStrictEqual([0, [apart]]);
            expect([plan?.steps, plan?.notices]).toStrictEqual([[], [apart]]);
            expect([removed === 0, acts(dev)]).toStrictEqual([false, []]);
            expect(error).toContain('nothing is done with bun');
        },
    );

    // invariant: with no lock Bun lists nothing, with exit 0, while its folders stand (Bun 1.5.0): no word says that an
    // apply would bring the package back, for an apply is refused.
    test('a missing lock is said as files that do not agree, never as a missing package', async () => {
        // Given - Spwn's package, and Bun's lock gone
        const { dev } = await installed();
        dev.held.add('bun-no-lock');

        // When - the package is updated, planned at night, then removed
        const [updated, said] = await dev.command(...updating(plugin));
        const plan = await nightly(dev);
        const [removed, , error] = await dev.command(...removal(plugin));

        // Then - the update and the night leave it, the removal is refused, and Bun ran nothing
        expect([updated, noticesOf(said)]).toStrictEqual([0, [apart]]);
        expect([plan?.steps, plan?.notices]).toStrictEqual([[], [apart]]);
        expect([removed === 0, acts(dev)]).toStrictEqual([false, []]);
        expect(error).toContain('the lock file of its global packages is missing');
    });

    // invariant: a registry that does not answer is never said to lack the package.
    test('a registry that does not answer refuses an update, and leaves a night as it is', async () => {
        // Given - Spwn's package, and no network
        const { dev } = await installed();
        dev.held.add('bun-offline');

        // When - the person updates it, then a night plans
        const [updated, , error] = await dev.command(...updating(plugin));
        const plan = await nightly(dev);

        // Then - the update says why, the night leaves the package, and Bun ran nothing
        expect([updated === 0, acts(dev)]).toStrictEqual([false, []]);
        expect(error).toContain(unheard);
        expect([plan?.steps, plan?.notices]).toStrictEqual([
            [],
            [expect.stringContaining(`${unheard}; left as it is`)],
        ]);
    });

    // invariant: Bun that cannot write its folder of commands installs the package, links nothing and fails.
    test('a folder of commands Bun cannot write refuses the install before Bun runs', async () => {
        // Given - a folder of commands of another user
        const dev = ubuntu('bun-closed');

        // When - the plugin is installed
        const [exit, , error] = await dev.command(...installing(plugin));

        // Then - the refusal names the folder, Bun ran nothing, and no record is left
        expect([exit === 0, acts(dev)]).toStrictEqual([false, []]);
        expect(error).toContain('bun cannot write its folder of commands, /usr/local/bin');
    });

    // invariant: an update whose new command no shell would find is not run: the version there stays whole.
    test.each([
        ['bun-closed', 'its manager cannot write its folder of commands'],
        [
            'bun-unlinked',
            'the new version brings a command, and nothing can be written in ~/.local/bin, where a shell finds it',
        ],
    ])(
        'a folder that cannot be written (%s) leaves the old version, and says so',
        async (mark, why) => {
            // Given - Spwn's package, behind the registry, and that folder closed
            const { dev } = await installed();
            dev.held.add(mark);

            // When - the person updates it, then a night plans
            const [updated, said] = await dev.command(...updating(plugin));
            const plan = await nightly(dev);

            // Then - both leave it and say why, and Bun ran nothing
            const left = `${plugin}: left cowsay, ${why}`;
            expect([updated, noticesOf(said)]).toStrictEqual([0, [left]]);
            expect([plan?.steps, plan?.notices, acts(dev)]).toStrictEqual([[], [left], []]);
        },
    );

    // invariant: with no lock Bun lists nothing at all, so the lock is looked at before the list.
    test.each([
        { mark: 'bun-no-lock', says: 'the lock file of its global packages is missing' },
        {
            mark: 'bun-asks:prettier',
            says: 'disagree about prettier. `bun install` run in /home/admin/.bun/install/global puts back',
        },
    ])('$mark is named with the way out', async ({ mark, says }) => {
        // Given - a package of the owner, and files of Bun that do not agree
        const dev = ubuntu('bun:semver@7.0.0', mark);

        // When - the plugin is installed
        const [exit, , error] = await dev.command(...installing(plugin));

        // Then - the reason is said, and Bun ran nothing
        expect([exit === 0, acts(dev)]).toStrictEqual([false, []]);
        expect(error).toContain(says);
    });

    // invariant: a package Spwn installed for one plugin is Spwn's for the next one too, in a later command as well.
    test('a second plugin shares the package, which goes with the last one that names it', async () => {
        // Given - the package installed for one plugin, then named by another
        const dev = ubuntu();
        await dev.command(...installing(plugin));
        const [joined, said] = await dev.command(...installing(other));

        // When - each is removed
        const [, left] = await dev.command(...removal(plugin));
        const between = dev.held.has('bun:cowsay@1.0.0');
        const [, gone] = await dev.command(...removal(other));

        // Then - one install, one removal, and no word of a stranger
        expect([joined, noticesOf(said), between]).toStrictEqual([0, undefined, true]);
        expect([noticesOf(left), noticesOf(gone)]).toStrictEqual([
            [`${plugin}: left cowsay, another plugin needs it`],
            undefined,
        ]);
        expect(acts(dev)).toStrictEqual(['bun add -g cowsay@1.0.0', 'bun remove -g cowsay']);
    });
});
