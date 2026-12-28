import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { strict } from '../../../../../extension/strict.ts';
import { installing, removal, updating } from '../../../__tests__/plugin/asked.ts';
import { folder, inWorld, stored } from '../../../__tests__/plugin/store.ts';
import type { World } from '../../../__tests__/plugin/world.adapter.ts';
import { carries, changed, shown } from '../../../contract/documents.ts';
import { plugins } from '../../../internal/infrastructure/page/plugins.ts';

const agent = '@spwn/claude-code';
const quiet = '@spwn/hushlogin';

// value: the one plugin of the store a fresh Mac holds before Spwn, and after a removal: macOS ships zsh.
const shipped = '@spwn/zsh';

// value: what the file of a plugin of the store gives a machine, its app by the way it is installed.
function shapeOf(plugin: string): string {
    const file = readFileSync(join(folder, `${plugin.slice('@spwn/'.length)}.yaml`), 'utf8');
    const app = / script:/u.test(file) ? 'script' : 'package';
    return ['app', 'files', 'skills', 'mcp']
        .filter((key) => new RegExp(`^${key}:`, 'mu').test(file))
        .map((key) => (key === 'app' ? app : key))
        .join(' ');
}

async function listedOn(dev: World): Promise<string> {
    const [, list] = await dev.command('plugins', 'list', '--on', 'dev');
    return list;
}

function timesIn(list: string, plugin: string): number {
    return strict(list, carries).plugins.filter((one) => one.plugin === plugin).length;
}

async function isInstalled(dev: World, plugin: string): Promise<boolean> {
    const [, page] = await dev.command('plugins', 'show', '--on', 'dev', plugin);
    return strict(page, shown).installed;
}

// value: how a plugin just installed is told: how many times the list names it, whether its page says it is there, and
// the exits of its update and its removal; then the same two once it is removed.
async function toldOf(dev: World, plugin: string) {
    const listed = timesIn(await listedOn(dev), plugin);
    const installed = await isInstalled(dev, plugin);
    const [updated] = await dev.command(...updating(plugin));
    const [removed] = await dev.command(...removal(plugin));
    const after = [timesIn(await listedOn(dev), plugin), await isInstalled(dev, plugin)];
    return { after, installed, listed, removed, updated };
}

describe('shapes', () => {
    afterEach(settled);

    // invariant: a plugin that put something on a machine is told there by every surface, whatever its file gives, and
    // one that put nothing is not: a list names what a removal can take back.
    test.each([
        ['linux', ['files', 'mcp', 'package', 'script', 'skills']],
        ['macos', ['files', 'package', 'script']],
    ] as const)(
        'every plugin of the store that places something on a machine of %s is listed once, shown installed, and gone once removed',
        async (os, every) => {
            // Given - each plugin of the store, on a machine of its own that carries an agent
            const told = new Map<string, unknown>();
            const shapes = new Set<string>();
            const nothing: string[] = [];
            for (const plugin of stored.filter((one) => one !== agent)) {
                const dev = inWorld(os);
                dev.held.add('jq').add('git');
                await dev.command(...installing(agent));

                // When - it is installed, then listed, shown, updated and removed
                const [exit, answer] = await dev.command(...installing(plugin));
                const steps = exit === 0 ? strict(answer, changed).steps : [];
                if (steps.some((step) => step.plugin === plugin)) {
                    shapes.add(shapeOf(plugin));
                    told.set(plugin, await toldOf(dev, plugin));
                } else if (exit === 0) {
                    nothing.push(...(timesIn(await listedOn(dev), plugin) === 0 ? [] : [plugin]));
                }
            }

            // Then - each is told there while it is, and every shape was among them
            const there = { installed: true, listed: 1, removed: 0, updated: 0 };
            expect(Object.fromEntries(told)).toStrictEqual(
                Object.fromEntries(
                    [...told.keys()].map((plugin) => [
                        plugin,
                        { ...there, after: [0, os === 'macos' && plugin === shipped] },
                    ]),
                ),
            );
            expect(every.filter((shape) => !shapes.has(shape))).toStrictEqual([]);
            expect(nothing).toStrictEqual([]);
        },
    );

    test('a plugin that only places a file is told by it, by its bare name too, and has its row in the window', async () => {
        // Given - the quiet login installed
        const dev = inWorld('linux');
        await dev.command(...installing('hushlogin'));

        // When - it is listed, shown by its bare name, and updated
        const list = await listedOn(dev);
        const [, page] = await dev.command('plugins', 'show', '--on', 'dev', 'hushlogin');
        const [, updated] = await dev.command(...updating('hushlogin'));

        // Then - each names the file, the update says it moves nothing, and the window's table has its row
        const file = { added: ['~/.hushlogin'], names: ['~/.hushlogin'], way: 'files' };
        expect(strict(list, carries).plugins).toStrictEqual([{ ...file, plugin: quiet }]);
        expect(strict(page, shown)).toMatchObject({ ...file, installed: true });
        expect(updated).toContain('no app of it is recorded here, so an update moves nothing');
        const rows = JSON.stringify(plugins(list));
        expect(rows).toContain(quiet);
    });

    test('a home that cannot be read hides no plugin an app was installed for, and the list says so', async () => {
        // Given - an app installed, on a machine whose home then answers no read
        const dev = inWorld('linux');
        await dev.command(...installing('ripgrep'));
        const run = dev.run.bind(dev);
        Object.defineProperty(dev, 'run', {
            value: async (...given: Parameters<typeof run>) =>
                JSON.stringify(given.slice(1)).includes('==spwn-home==')
                    ? await Promise.resolve({ exit: 1, output: '' })
                    : await run(...given),
        });

        // When - the plugins of the machine are listed
        const { notices, plugins: listed } = strict(await listedOn(dev), carries);

        // Then - the app is there, and what could not be read is said
        expect(listed.map((one) => one.plugin)).toStrictEqual(['@spwn/ripgrep']);
        expect(notices?.join('\n')).toContain('What plugins placed in the home could not be read');
    });
});
