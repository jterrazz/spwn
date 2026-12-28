import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { updatesOf } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, removal, updating } from '../../../__tests__/plugin/asked.ts';
import { following, inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import type { World } from '../../../__tests__/plugin/world.adapter.ts';
import { changed, planned } from '../../../contract/documents.ts';

const plugin = '@fleet/lint';
const other = '@fleet/format';
const gives = 'To give it to Spwn, run `uv tool uninstall ruff`, then apply';
const seen = `${plugin}: left ruff, it is on the machine, and Spwn does not know who installed it. To update it yourself, run \`uv tool install ruff@latest\`. ${gives}`;
const night = withheld(background());

function manifestOf(name: string): string {
    return `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        uv: ${name}\n`;
}

// value: an Ubuntu that holds uv and what is given, and follows a file naming a plugin of one tool of uv.
function ubuntu(...marks: readonly string[]) {
    const dev = inWorld(
        'linux',
        {
            beside: new Map([
                [plugin, manifestOf('ruff')],
                [other, manifestOf('black')],
            ]),
            store: true,
        },
        new Map(),
        following({ plugins: JSON.stringify([plugin]) }),
    );
    for (const mark of ['uv', ...marks]) {
        dev.held.add(mark);
    }
    return dev;
}

// value: the root's word in a night: never given.
async function noRoot(): Promise<never> {
    return await Promise.reject(new Error('the night asks no root'));
}

// value: each command that changed a tool of uv.
function acts(dev: World): readonly string[] {
    return dev.ran.filter((line) => /^uv tool (?:install|uninstall|upgrade)/u.test(line));
}

// value: the same machine once Spwn installed the tool, now behind the index, its trace empty.
async function installed() {
    const dev = ubuntu();
    const [exit] = await dev.command(...installing(plugin));
    const rows = await dev.shelf.rows(background());
    const [[key, row] = ['', '']] = rows;
    dev.shelf.lay(key, row.replace('"version":"1.0.0"', '"version":"0.9.0"'));
    const moves = (dev.part.keys ?? []).find((one) => one.name === 'plugins');
    dev.held.add('uv-behind:ruff');
    dev.ran.splice(0);
    return {
        dev,
        exit,
        nightly: async () =>
            moves === undefined ? undefined : await updatesOf(moves)?.(night, dev),
        row,
    };
}

// value: the owner puts a copy in the place of the one there.
function replaced(dev: World): void {
    dev.held.delete('uv:ruff');
    dev.held.add('uv:ruff');
}

function noticesOf(output: string): readonly string[] | undefined {
    return strict(output, changed).notices;
}

afterEach(settled);

describe('uv', () => {
    test('a tool Spwn installs has a receipt, is updated, then removed', async () => {
        // Given - a tool installed by Spwn, behind the index
        const { dev, exit, row } = await installed();

        // When - it is updated, then removed
        const [updated] = await dev.command(...updating(plugin));
        const [removed] = await dev.command(...removal(plugin));

        // Then - each ran one command, with no force, and nothing is left
        expect([exit, updated, removed]).toStrictEqual([0, 0, 0]);
        expect(row).toContain('"receipts":[{');
        expect(acts(dev)).toStrictEqual(['uv tool install ruff==1.0.0', 'uv tool uninstall ruff']);
        expect([dev.held.has('uv:ruff'), await dev.shelf.rows(background())]).toStrictEqual([
            false,
            new Map(),
        ]);
    });

    test('a night updates the tool Spwn installed, and the next has nothing to do', async () => {
        // Given - the same tool, behind
        const { dev, nightly } = await installed();

        // When - two nights pass
        const plan = await nightly();
        const carried = await plan?.carry?.(night, noRoot);
        const next = await nightly();

        // Then - one command, and no word
        expect([plan?.steps.length, carried?.[0].length, carried?.[1]]).toStrictEqual([
            1,
            1,
            undefined,
        ]);
        expect(acts(dev)).toStrictEqual(['uv tool install ruff==1.0.0']);
        expect([next?.steps, next?.notices]).toStrictEqual([[], undefined]);
    });

    // invariant: a record says a version only of a tool that is there: the install of one says nothing of the next.
    test('two tools of one command are recorded each at its own step', async () => {
        // Given - a machine whose records are read just before the second tool is installed
        const dev = ubuntu();
        const { run } = dev;
        let between = '';
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                if (args.includes('black==1.0.0')) {
                    const rows = await dev.shelf.rows(background());
                    between = [...rows.values()].find((row) => row.includes(other)) ?? '';
                }
                return await run(...args);
            },
        });

        // When - both are installed
        const [exit] = await dev.command(...installing(plugin, other));

        // Then - the second had no version and no receipt yet, and both have one after
        expect([exit, between.includes('"names":["black"]')]).toStrictEqual([0, true]);
        expect(between).not.toContain('"version":"1.0.0"');
        const rows = await dev.shelf.rows(background());
        expect([...rows.values()].filter((row) => row.includes('"receipts":[{'))).toHaveLength(2);
    });

    // invariant: an index that does not answer one night leaves its plugin alone, and the night does not fail for it.
    test('a night whose index does not answer leaves the tool, and says so', async () => {
        // Given - a tool behind, on a machine curl gets no answer from
        const { dev, nightly } = await installed();
        const { run } = dev;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) =>
                args.includes('/usr/bin/curl') ? { exit: 6, output: '' } : await run(...args),
        });

        // When - the night plans
        const plan = await nightly();

        // Then - no step, and one sentence that names the plugin
        expect([plan?.steps, plan?.notices, acts(dev)]).toStrictEqual([
            [],
            [expect.stringContaining(plugin)],
            [],
        ]);
    });

    test('a copy its owner put in its place is never updated or removed', async () => {
        // Given - the tool installed again by hand, at the same version
        const { dev, nightly } = await installed();
        replaced(dev);

        // When - the night looks, then the person updates and removes it
        const plan = await nightly();
        const [updated, first] = await dev.command(...updating(plugin));
        const [removed, second] = await dev.command(...removal(plugin));

        // Then - it is left and said each time, and no command of uv changed it
        const why = `${plugin}: left ruff, the installed copy changed`;
        expect([plan?.steps, plan?.notices]).toStrictEqual([[], [`${why}. ${gives}`]]);
        expect([updated, noticesOf(first)]).toStrictEqual([0, [`${why}. ${gives}`]]);
        expect([removed, noticesOf(second)]).toStrictEqual([0, [why]]);
        expect([acts(dev), dev.held.has('uv:ruff')]).toStrictEqual([[], true]);
    });

    // invariant: a tool that was there before is nobody's that Spwn knows: no step, no record, one notice, exit 0.
    test('a tool there before is left by the plan, the apply, the update and the removal', async () => {
        // Given - a tool the owner installed with uv
        const dev = ubuntu('uv:ruff');

        // When - it is planned, installed, updated and removed by its name
        const [exit, output] = await planOf(dev, plugin);
        const answers = [
            await dev.command(...installing(plugin)),
            await dev.command(...updating(plugin)),
            await dev.command(...removal(plugin)),
        ];

        // Then - each says it is left, and neither uv nor the memory was touched
        const { notices, steps } = strict(output, planned);
        expect([exit, steps, notices]).toStrictEqual([0, [], [seen]]);
        expect(answers.map(([code]) => code)).toStrictEqual([0, 0, 0]);
        const stays = `${plugin}: left ruff, it is on the machine, and Spwn does not know who installed it. To remove it yourself, run \`uv tool uninstall ruff\``;
        expect(answers.map(([, said]) => noticesOf(said))).toStrictEqual([[seen], [seen], [stays]]);
        expect([acts(dev), await dev.shelf.rows(background())]).toStrictEqual([[], new Map()]);
    });

    test('a tool there before is said by the list and by the night', async () => {
        // Given - the same machine
        const dev = ubuntu('uv:ruff');
        const moves = (dev.part.keys ?? []).find((one) => one.name === 'plugins');

        // When - the list is read, then the night plans
        const [exit, output] = await dev.command('plugins', 'list', '--on', 'dev');
        const plan = moves === undefined ? undefined : await updatesOf(moves)?.(night, dev);

        // Then - both say it once
        expect([exit, output.split(seen).length]).toStrictEqual([0, 2]);
        expect([plan?.steps, plan?.notices]).toStrictEqual([[], [seen]]);
    });

    // invariant: uv leaves a tool whose own file is broken out of its list, with exit 0: its folder says it is there.
    test('a tool uv no longer lists but keeps the folder of is never installed over', async () => {
        // Given - a broken tool of the owner
        const dev = ubuntu('uv-broken:ruff');

        // When - the plugin is planned, then installed
        const [exit, , error] = await planOf(dev, plugin);
        const [second] = await dev.command(...installing(plugin));

        // Then - both are refused, and uv ran nothing
        expect([exit === 0, second === 0, acts(dev)]).toStrictEqual([false, false, []]);
        expect(error).toContain('ruff');
    });

    // invariant: a move that failed reads what stands. A tool whose folder uv keeps and does not list is refused in its own
    // words, with the way to remove it, and is never said as a list that could not be read.
    test('a move to uv that leaves a broken tool behind says how to remove what is left', async () => {
        // Given - a tool Spwn installed by apt, whose plugin now offers uv too, where uv leaves a broken tool as it fails
        const beside = new Map([[plugin, manifestOf('ruff').replace('uv: ruff', 'apt: ruff')]]);
        const dev = inWorld('linux', { beside, store: true });
        dev.held.add('uv');
        const [exit] = await dev.command(...installing(plugin));
        beside.set(plugin, manifestOf('ruff').replace('uv: ruff', 'apt: ruff\n        uv: ruff'));
        const { run } = dev;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                if (!wordsOf(args).join(' ').includes('uv tool install')) {
                    return await run(...args);
                }
                dev.held.add('uv-broken:ruff');
                return { exit: 2, output: '' };
            },
        });

        // When - it is moved to uv
        const moving = ['plugins', 'move', '--on', 'dev', plugin, '--to', 'uv'];
        const [moved, , said] = await dev.command(...moving);

        // Then - the refusal names what uv keeps and its way out, not a copy that may stand
        expect([exit, moved]).toStrictEqual([0, 1]);
        expect(said).toContain('uv keeps a folder for ruff and does not list it');
        expect(said).toContain('`uv tool uninstall ruff`');
        expect(said).not.toContain('may have been installed');
    });

    test('a command of that name already there refuses the install, with no force and no receipt', async () => {
        // Given - a program of the owner named as the tool
        const dev = ubuntu('command:ruff');

        // When - the plugin is installed
        const [exit] = await dev.command(...installing(plugin));

        // Then - uv refused, and Spwn claims nothing
        expect(exit).not.toBe(0);
        expect(acts(dev)).toStrictEqual(['uv tool install ruff==1.0.0']);
        const rows = await dev.shelf.rows(background());
        expect([...rows.values()].join('')).not.toContain('"receipts":[{');
    });
});
