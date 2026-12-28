import { settled } from '@spwn/test/double';

import { updatesOf } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    background,
    recordedOutput,
    recording,
} from '../../../../../kernel/confirmation/context.ts';
import { installing, removal, updating } from '../../../__tests__/plugin/asked.ts';
import { following, inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import type { World } from '../../../__tests__/plugin/world.adapter.ts';
import { changed, planned } from '../../../contract/documents.ts';
import { copyOf } from '../../../internal/application/identity.ts';

const plugin = '@fleet/node';
const other = '@fleet/npm';
const night = withheld(background());
const manifest = "kind: plugin\nsummary: 'Node.'\napp:\n    install:\n        mise: node\n";
const gives = 'To give it to Spwn, run `mise uninstall node@22.24.0`, then apply';
const seen = `${plugin}: left node@22, it is on the machine, and Spwn does not know who installed it. To update it yourself, run \`mise -C / upgrade --bump node@22\`. ${gives}`;
const there = `${plugin}: node 22.24.0 was already on the machine, and Spwn does not know who installed it, so Spwn uses it, and never updates or removes it. ${gives}`;
const asked = `${plugin}: left node@22, its manager kept it: another of its files asks for it, or a program still runs from it`;

// value: an Ubuntu that holds mise and what is given, and follows a file that pins the plugins of Node to mise at 22.
function ubuntu(names: readonly string[], ...marks: readonly string[]) {
    const pins = names.map((name) => ({ name, version: '22', via: 'mise' }));
    const beside = new Map([plugin, other].map((name) => [name, manifest] as const));
    const dev = inWorld(
        'linux',
        { beside, store: true },
        new Map(),
        following({ plugins: JSON.stringify(pins) }),
    );
    for (const mark of ['mise', ...marks]) {
        dev.held.add(mark);
    }
    return dev;
}

// value: the root's word in a night: never given.
async function noRoot(): Promise<never> {
    return await Promise.reject(new Error('the night asks no root'));
}

// value: each command that changed a tool of mise, by its words and the names it was handed.
function acts(dev: World): readonly string[] {
    return dev.ran.flatMap((line) => {
        const verb = /--yes (?<verb>use|unuse|unuse --no-prune) --path/u.exec(line)?.groups?.verb;
        return verb === undefined ? [] : [`${verb} ${line.split(' sh ').at(-1) ?? ''}`];
    });
}

// value: the night's plan of the file the machine follows.
async function nightly(dev: ReturnType<typeof ubuntu>) {
    const moves = (dev.part.keys ?? []).find((one) => one.name === 'plugins');
    return moves === undefined ? undefined : await updatesOf(moves)?.(night, dev);
}

// value: the versions of Node on the machine, by who asks for them.
function nodes(dev: World): readonly string[] {
    return [...dev.held].filter((one) => /^mise(?:-his|-other)?:/u.test(one)).toSorted();
}

// value: the same machine once Spwn installed Node, whose copy and record then say an older version, its trace empty.
async function installed(...names: readonly string[]) {
    const all = names.length === 0 ? [plugin] : names;
    const dev = ubuntu(all);
    const [exit] = await dev.command(...installing(...all));
    const rows = await dev.shelf.rows(background());
    dev.ran.splice(0);
    return { dev, exit, rows };
}

function noticesOf(output: string): readonly string[] | undefined {
    return strict(output, changed).notices;
}

afterEach(settled);

describe('mise', () => {
    test('a tool Spwn installs has a receipt, and a removal takes that version alone', async () => {
        // Given - Node installed by Spwn, beside another version of the owner's
        const { dev, exit, rows } = await installed();
        dev.held.add('mise-other:node@20.11.0');

        // When - it is removed
        const [removed, said] = await dev.command(...removal(plugin));

        // Then - one command, no word, and the owner's version is there
        expect([exit, removed, noticesOf(said)]).toStrictEqual([0, 0, undefined]);
        expect([...rows.values()].join('')).toContain('"receipts":[{');
        expect([acts(dev), nodes(dev)]).toStrictEqual([
            ['unuse node'],
            ['mise-other:node@20.11.0'],
        ]);
        const kept = await dev.shelf.rows(background());
        expect(kept).toStrictEqual(new Map());
    });

    // invariant: an update stays within the version the file pins, and the version it replaces goes with it.
    test('a night updates the tool within its pin, and the next has nothing to do', async () => {
        // Given - Node, whose record says an older version
        const { dev, rows } = await installed();
        const [[key, row] = ['', '']] = rows;
        dev.shelf.lay(key, row.replace('"version":"22.24.0"', '"version":"22.1.0"'));

        // When - two nights pass
        const plan = await nightly(dev);
        const carried = await plan?.carry?.(night, noRoot);
        const next = await nightly(dev);

        // Then - one command, at 22, and no word
        expect([carried?.[0].length, carried?.[1], acts(dev)]).toStrictEqual([
            1,
            undefined,
            ['use node 22.24.0'],
        ]);
        expect([next?.steps, next?.notices]).toStrictEqual([[], undefined]);
    });

    // invariant: the version an update replaces goes with it, unless another file of mise asks for it.
    test.each([
        { asks: [], left: ['mise:node@22.24.0'], state: 'no other file asks for' },
        {
            asks: ['mise-asks:node@22.1.0'],
            left: ['mise-other:node@22.1.0', 'mise:node@22.24.0'],
            state: 'a project asks for',
        },
    ])('an update of a version $state', async ({ asks, left }) => {
        // Given - an older version of Node, which Spwn installed
        const { dev, rows } = await installed();
        dev.held.delete('mise:node@22.24.0');
        for (const one of ['mise:node@22.1.0', ...asks]) {
            dev.held.add(one);
        }
        const copy = JSON.stringify(await copyOf(background(), dev, 'mise', 'node@22'));
        const [[key, row] = ['', '']] = rows;
        const older = row.replace(/"copy":"[^"]*"/u, `"copy":${copy}`);
        dev.shelf.lay(key, older.replace('"version":"22.24.0"', '"version":"22.1.0"'));

        // When - it is updated
        const [exit, said] = await dev.command(...updating(plugin));

        // Then - the newer one is there, and the older one only where it is asked for
        expect([exit, noticesOf(said), nodes(dev)]).toStrictEqual([0, undefined, left]);
    });

    // invariant: mise keeps a version another of its files asks for, with exit 0: the removal says that it stays.
    test('a version another file asks for stays after the removal, and is said', async () => {
        // Given - Node installed by Spwn, which a project of the owner asks for too
        const { dev } = await installed();
        dev.held.add('mise-asks:node@22.24.0');

        // When - it is removed
        const [removed, said] = await dev.command(...removal(plugin));

        // Then - it is there, and said
        expect([removed, noticesOf(said), nodes(dev)]).toStrictEqual([
            0,
            [asked],
            ['mise-other:node@22.24.0'],
        ]);
    });

    test('a copy its owner put in its place is never updated or removed', async () => {
        // Given - the version installed again by hand
        const { dev } = await installed();
        dev.held.delete('mise:node@22.24.0');
        dev.held.add('mise:node@22.24.0');

        // When - the person updates it, then removes it
        const [updated, first] = await dev.command(...updating(plugin));
        const [removed, second] = await dev.command(...removal(plugin));

        // Then - it is left and said each time, and mise changed nothing
        const why = `${plugin}: left node@22, the installed copy changed`;
        expect([updated, noticesOf(first)]).toStrictEqual([0, [`${why}. ${gives}`]]);
        expect([removed, noticesOf(second)]).toStrictEqual([0, [why]]);
        expect([acts(dev), nodes(dev)]).toStrictEqual([[], ['mise:node@22.24.0']]);
    });

    // invariant: mise ends 0 for a version already there, so an install over the owner's copy earns no receipt.
    test('a version the owner installed by hand is never taken for a copy of Spwn', async () => {
        // Given - the very version the pin resolves to, which no file asks for
        const dev = ubuntu([plugin], 'mise-other:node@22.24.0');

        // When - the plugin is planned, installed, then removed
        const [, plan] = await planOf(dev, plugin);
        const [exit, answer] = await dev.command(...installing(plugin));
        const rows = await dev.shelf.rows(background());
        const [removed] = await dev.command(...removal(plugin));

        // Then - the plan and the install say it was there, no receipt was taken, and the version was never removed
        expect([strict(plan, planned).notices, noticesOf(answer)]).toStrictEqual([
            [there],
            [there],
        ]);
        expect([exit, removed]).toStrictEqual([0, 0]);
        expect([...rows.values()].join('')).not.toContain('"receipts":[{');
        expect(nodes(dev)).toStrictEqual(['mise-other:node@22.24.0']);
    });

    // invariant: a version nobody is known to have installed is the machine's again once its plugin is gone: it stays, and
    // Spwn's own file, which its owner does not write, no longer makes mise run it.
    test('a removal takes its pin out of the file of Spwn, and leaves a version that was there', async () => {
        // Given - Node, there before the plugin that uses it
        const dev = ubuntu([plugin], 'mise-other:node@22.24.0');
        await dev.command(...installing(plugin));
        dev.ran.splice(0);

        // When - the plugin is removed
        const [removed, said] = await dev.command(...removal(plugin));

        // Then - no pin is left, the version is, and the answer gives the command that removes that very version
        const left = `${plugin}: left node@22, no receipt, so Spwn does not know who installed it. To remove it yourself, run \`mise uninstall node@22.24.0\``;
        expect([removed, noticesOf(said)]).toStrictEqual([0, [left]]);
        expect([acts(dev), nodes(dev)]).toStrictEqual([
            ['unuse --no-prune node'],
            ['mise-other:node@22.24.0'],
        ]);
    });

    // invariant: what a person was told of a copy they may have installed is in the journal of the act, not only in an answer.
    test('the journal of an install keeps what it said of a version that was there', async () => {
        // Given - an install the journal records, over a version that was there
        const dev = ubuntu([plugin], 'mise-other:node@22.24.0');
        const journaled = recording(background(), 'plugins.install');
        dev.commandContext = journaled;

        // When - it is installed
        const [exit] = await dev.command(...installing(plugin));

        // Then - the sentence is there, once
        expect(exit).toBe(0);
        expect(recordedOutput(journaled).split(there)).toHaveLength(2);
    });

    test('a configuration mise cannot read is said by its own line, and nothing is done', async () => {
        // Given - the owner's file of mise, broken
        const dev = ubuntu([plugin], 'mise-broken');

        // When - the plugin is planned
        const [exit, , said] = await planOf(dev, plugin);

        // Then - the plan is refused with the file and the place mise names
        const why = '~/.config/mise/config.toml: TOML parse error at line 1, column 7';
        expect([exit, acts(dev)]).toStrictEqual([1, []]);
        expect(said).toContain(
            `cannot read package inventory with mise: mise could not read its configuration: ${why}`,
        );
    });

    // invariant: the owner's own file wins: nothing is installed for the plugin, and nothing is recorded.
    test("a tool the owner's own file pins is said, and no record is written", async () => {
        // Given - the owner's file, which pins Node at another version
        const dev = ubuntu([plugin], 'mise-his:node@24.22.2');

        // When - the plugin is planned, then installed
        const [exit, output] = await planOf(dev, plugin);
        const [second] = await dev.command(...installing(plugin));

        // Then - no step, his file named, and the memory holds nothing
        const { notices, steps } = strict(output, planned);
        expect([exit, second, steps, acts(dev)]).toStrictEqual([0, 0, [], []]);
        expect(notices).toStrictEqual([expect.stringContaining('his file wins')]);
        const kept = await dev.shelf.rows(background());
        expect(kept).toStrictEqual(new Map());
    });

    test("a tool Spwn's file pins with no record is left, and said by the plan and the night", async () => {
        // Given - Node, which Spwn's file pins with no record
        const dev = ubuntu([plugin], 'mise:node@22.24.0');

        // When - it is planned, then a night plans
        const [exit, output] = await planOf(dev, plugin);
        const plan = await nightly(dev);

        // Then - no step, and the same sentence
        const { notices, steps } = strict(output, planned);
        expect([exit, steps, notices]).toStrictEqual([0, [], [seen]]);
        expect([plan?.steps, plan?.notices]).toStrictEqual([[], [seen]]);
    });

    test('two plugins of one tool share it, and the last one removed takes it', async () => {
        // Given - Node, asked by two plugins
        const { dev, exit } = await installed(plugin, other);

        // When - one is removed, then the other
        const [, first] = await dev.command(...removal(plugin));
        const between = nodes(dev);
        const [, second] = await dev.command(...removal(other));

        // Then - it stays for the other, then goes
        expect([exit, noticesOf(first), between]).toStrictEqual([
            0,
            [`${plugin}: left node@22, another plugin needs it`],
            ['mise:node@22.24.0'],
        ]);
        expect([noticesOf(second), nodes(dev)]).toStrictEqual([undefined, []]);
    });

    // invariant: mise ends 0 with no version when no server answers: that is never said as a tool it does not hold.
    test('no network refuses an update, and leaves a night as it is', async () => {
        // Given - Node installed by Spwn, and no network
        const { dev } = await installed();
        dev.held.add('mise-offline');

        // When - the person updates it, then a night plans
        const [updated, , error] = await dev.command(...updating(plugin));
        const plan = await nightly(dev);

        // Then - the update says why, the night leaves it, and mise changed nothing
        const why = `${plugin}: mise could not read the versions of node`;
        expect([updated === 0, plan?.steps, acts(dev)]).toStrictEqual([false, [], []]);
        expect(error).toContain(why);
        expect(plan?.notices).toStrictEqual([expect.stringContaining(`${why}; left as it is`)]);
    });

    // invariant: `node` and `node@22` are one tool of mise, so two plugins that write it apart share it all the same.
    test('two plugins that name one tool otherwise share it, one installed after the other', async () => {
        // Given - Node pinned for one plugin, and named with no version by the other
        const files = new Map([plugin, other].map((name) => [name, manifest] as const));
        const pins = JSON.stringify([{ name: plugin, version: '22', via: 'mise' }, other]);
        const dev = inWorld(
            'linux',
            { beside: files, store: true },
            new Map(),
            following({ plugins: pins }),
        );
        dev.held.add('mise');
        await dev.command(...installing(plugin));

        // When - the other is installed, then each is removed
        const [exit, said] = await dev.command(...installing(other));
        const [, first] = await dev.command(...removal(plugin));
        const between = nodes(dev);
        const [, second] = await dev.command(...removal(other));

        // Then - one install, and the tool goes with the last plugin
        expect([exit, noticesOf(said), between]).toStrictEqual([
            0,
            undefined,
            ['mise:node@22.24.0'],
        ]);
        expect(noticesOf(first)).toStrictEqual([
            `${plugin}: left node@22, another plugin needs it`,
        ]);
        expect([noticesOf(second), nodes(dev), acts(dev)]).toStrictEqual([
            undefined,
            [],
            ['use node@22.24.0', 'unuse node'],
        ]);
    });
});
