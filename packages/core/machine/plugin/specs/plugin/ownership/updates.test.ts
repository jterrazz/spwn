import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { updatesOf } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { progressingOn } from '../../../../../kernel/call/progress.ts';
import { named, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background, recordedPart, recording } from '../../../../../kernel/confirmation/context.ts';
import { installing, updating } from '../../../__tests__/plugin/asked.ts';
import { requirements, walk } from '../../../__tests__/plugin/ownership/walk.adapter.ts';
import type { Manager } from '../../../__tests__/plugin/ownership/walk.adapter.ts';
import { following, inWorld } from '../../../__tests__/plugin/store.ts';
import type { World } from '../../../__tests__/plugin/world.adapter.ts';
import { changed } from '../../../contract/documents.ts';

const tool = '@fleet/tool';
const managers = ['apt', 'formula', 'cask'] as const;

// value: how the owner of each copy hands it over.
const hands = {
    apt: 'sudo apt-get remove',
    cask: 'brew uninstall --cask',
    formula: 'brew uninstall --formula',
} as const;

function handed(by: Manager, name: string): string {
    return `${tool}: left ${name}, the installed copy changed. To give it to Spwn, run \`${hands[by]} ${name}\`, then apply`;
}

// value: each command of a trace that asks a manager to upgrade one package.
function upgrades(trace: readonly string[], name: string): readonly string[] {
    return trace.filter(
        (line) =>
            /--only-upgrade|brew upgrade/u.test(line) &&
            !/ --print-uris install| --dry-run/u.test(line) &&
            line.split(/[ =]/u).includes(name),
    );
}

// value: a machine whose copies Spwn installed, each behind its manager, and the first package its plugin names.
async function seeded(by: Manager) {
    const one = walk(by);
    await one.seed('remove');
    await one.dev.shelf.aged(background());
    return { name: requirements(by)[0] ?? '', one };
}

// value: a machine whose owner puts a copy in the place of the one there, right after Spwn first read its receipt.
function swapping(dev: World, name: string, swap: () => void): () => boolean {
    const { run } = dev;
    let swapped = false;
    Object.defineProperty(dev, 'run', {
        value: async (...args: Parameters<typeof run>) => {
            const ran = await run(...args);
            const words = wordsOf(args);
            if (!swapped && words[1] === '-ec' && words.at(-1) === name) {
                swapped = true;
                swap();
            }
            return ran;
        },
    });
    return () => swapped;
}

// value: a Mac that follows a file naming one formula Spwn installed at 0.9, Homebrew now at 1.0.
async function behind() {
    const manifest = "kind: plugin\nsummary: 'A filter.'\napp:\n    install:\n        brew: jq\n";
    const shared = { beside: new Map([[tool, manifest]]), store: true };
    const followed = following({ plugins: JSON.stringify([tool]) });
    const dev = inWorld('bare macos', shared, new Map(), followed);
    dev.held.add('brew');
    await dev.command(...installing(tool));
    const rows = await dev.shelf.rows(background());
    const [[key, row] = ['', '']] = rows;
    dev.shelf.lay(key, row.replace('"version":"1.0"', '"version":"0.9"'));
    dev.ran.splice(0);
    const moves = (dev.part.keys ?? []).find((one) => one.name === 'plugins');
    const night = withheld(background());
    const plan = async () => await (moves && updatesOf(moves))?.(night, dev);
    const carry = async (planned: Awaited<ReturnType<typeof plan>>) =>
        await planned?.carry?.(night, noRoot);
    return { carry, dev, plan };
}

// value: the root's word in a night: never given.
async function noRoot(): Promise<never> {
    return await Promise.reject(new Error('the night asks no root'));
}

// value: the parts a running update of a plugin says, each before which command, and the one its line keeps.
async function partsOf(dev: Awaited<ReturnType<typeof behind>>['dev'], plugin: string) {
    const told: (readonly [part: string, ran: number])[] = [];
    const context = recording(background(), 'plugins.update');
    const on = progressingOn(named(context, plugin), {
        measure: () => undefined,
        part: (name) => {
            told.push([name, dev.ran.length]);
        },
        step: () => undefined,
    });
    const update = (dev.part.calls ?? [])
        .map((bound) => bound(dev))
        .find((one) => one.meta().name === 'plugins.update');
    await update?.invoke(on, JSON.stringify({ manager: '', plugin }));
    return { recorded: recordedPart(context), told };
}

function reinstalled(dev: World): void {
    dev.held.delete('formula:jq');
    dev.held.add('formula:jq');
}

afterEach(settled);

describe('updates', () => {
    test('an update says its apps before it asks a manager, and its line keeps those that moved', async () => {
        // Given - a formula one version behind
        const { dev } = await behind();

        // When - it is updated, then updated again with nothing left to move
        const first = await partsOf(dev, tool);
        const again = await partsOf(dev, tool);

        // Then - its app is said before any command and kept, and one that moved nothing keeps none
        expect(first.told[0]).toStrictEqual([tool, 0]);
        expect([first.recorded, again.recorded]).toStrictEqual([tool, undefined]);
    });

    // invariant: an update takes the place of a copy as a removal takes it away, so it needs the same receipt.
    test.each(managers)('%s never updates a copy its owner put in its place', async (by) => {
        // Given - the package was installed again by hand, at the very same version
        const { name, one } = await seeded(by);
        one.replace(name);

        // When - its plugin is updated
        const [exit, output] = await one.dev.command(...updating(tool));

        // Then - no command names it, and the answer says why, once
        const { notices = [] } = strict(output, changed);
        expect([exit, upgrades(one.trace, name)]).toStrictEqual([0, []]);
        expect(notices.filter((says) => says.includes(` ${name},`))).toStrictEqual([
            handed(by, name),
        ]);
    });

    // invariant: the receipt is read just before the command, not only when the update is planned.
    test.each(managers)(
        '%s leaves a copy that changes between the plan and the command',
        async (by) => {
            // Given - an owner who installs it again right after Spwn first looked at it
            const { name, one } = await seeded(by);
            const swapped = swapping(one.dev, name, () => {
                one.replace(name);
            });

            // When - its plugin is updated
            const [exit, output] = await one.dev.command(...updating(tool));

            // Then - it was not upgraded, and the answer says why, once
            const { notices = [] } = strict(output, changed);
            expect([swapped(), exit, upgrades(one.trace, name)]).toStrictEqual([true, 0, []]);
            expect(notices.filter((says) => says.includes(` ${name},`))).toStrictEqual([
                handed(by, name),
            ]);
        },
    );

    // invariant: a receipt that cannot be read is not a yes.
    test.each(managers)('%s leaves a copy whose receipt cannot be read', async (by) => {
        // Given - a machine whose metadata answers nothing
        const { name, one } = await seeded(by);
        one.dev.held.receipt = (argv) => (argv[1] === '-ec' ? { exit: 1, output: '' } : undefined);

        // When - its plugin is updated
        const [exit, output] = await one.dev.command(...updating(tool));

        // Then - nothing was upgraded, and the answer says so
        const why =
            by === 'apt'
                ? 'the installed copies are missing or their receipts are unreadable'
                : 'the installed copy is missing or its receipt is unreadable';
        const said = strict(output, changed).notices?.[0] ?? '';
        expect([exit, upgrades(one.trace, name)]).toStrictEqual([0, []]);
        expect(said.startsWith(`${tool}: left ${name}`)).toBe(true);
        expect(said).toMatch(
            new RegExp(
                `${why}\\. If (?:it is|they are) missing, an apply brings (?:it|them) back$`,
                'u',
            ),
        );
    });

    test('a package that was there before is left by an update, and the others move', async () => {
        // Given - git was the owner’s before the plugin that also names it
        const { one } = await seeded('apt');

        // When - the plugin is updated
        const [exit, output] = await one.dev.command(...updating(tool));

        // Then - Spwn’s two packages are asked for, and git is said to stay
        const asked = ['tool', 'tool-data', 'git'].map((name) => upgrades(one.trace, name).length);
        expect([exit, asked]).toStrictEqual([0, [1, 1, 0]]);
        expect(strict(output, changed).notices).toStrictEqual([
            `${tool}: left git, it was there when this plugin was installed, and Spwn does not know who installed it. To update it yourself, run \`sudo apt-get install --only-upgrade git\``,
        ]);
    });

    test('several packages that were there before are one sentence, with one command', async () => {
        // Given - an Ubuntu that held git and tool-data, then a plugin that names both beside its own tool
        const manifest =
            "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool, tool-data, git]\n";
        const dev = inWorld('linux', { beside: new Map([[tool, manifest]]), store: false });
        dev.held.add('apt:git').add('apt:tool-data');
        const [installed] = await dev.command(...installing(tool));

        // When - the plugin is updated
        const [exit, output] = await dev.command(...updating(tool));

        // Then - both are left in one line
        expect([installed, exit, strict(output, changed).notices]).toStrictEqual([
            0,
            0,
            [
                `${tool}: left tool-data, git, they were there before their plugins, and Spwn does not know who installed them. To update them yourself, run \`sudo apt-get install --only-upgrade tool-data git\``,
            ],
        ]);
    });

    test('a night leaves a formula its owner installed again, and says so', async () => {
        // Given - a formula Spwn installed, behind, then installed again by hand
        const { dev, plan } = await behind();
        reinstalled(dev);

        // Then - the night plans no step for it, and one notice
        const planned = await plan();
        expect(planned?.steps).toStrictEqual([]);
        expect(planned?.notices).toStrictEqual([handed('formula', 'jq')]);
    });

    test('a night leaves a formula installed again after its plan, and says so once', async () => {
        // Given - a night that planned the update of a copy Spwn installed
        const { carry, dev, plan } = await behind();
        const planned = await plan();
        reinstalled(dev);

        // When - it is carried
        const carried = await carry(planned);

        // Then - the plan had a step and nothing to say, no upgrade ran, and the carry says why
        expect([planned?.steps.length, planned?.notices]).toStrictEqual([1, undefined]);
        expect(carried).toStrictEqual([[], undefined, [handed('formula', 'jq')]]);
        expect(upgrades(dev.ran, 'jq')).toStrictEqual([]);
    });

    test('a night updates the formula Spwn installed, and its new copy stays Spwn’s', async () => {
        // Given - the same machine, nothing changed by hand
        const { carry, dev, plan } = await behind();

        // When - two nights pass
        const carried = await carry(await plan());
        const next = await plan();

        // Then - the first upgraded it, and the second has nothing to do or to say
        expect([carried?.[0].length, carried?.[1], carried?.[2]]).toStrictEqual([1, undefined, []]);
        expect(upgrades(dev.ran, 'jq')).toHaveLength(1);
        expect([next?.steps, next?.notices]).toStrictEqual([[], undefined]);
    });
});
