import { settled } from '@spwn/test/double';

import { source } from '../../../internal/application/source.ts';
import { following, inWorld } from '../__setup__/store.ts';
import type { System } from '../__setup__/world.adapter.ts';

const encoder = new TextEncoder();

// value: a tool apt and uv can each install.
const tool =
    "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n        uv: tool\n";

// value: an editor Homebrew installs as a cask, and a command it installs as a formula.
const zed = "kind: plugin\nsummary: 'An editor.'\napp:\n    install:\n        cask: zed\n";
const jq = "kind: plugin\nsummary: 'A command.'\napp:\n    install:\n        brew: jq\n";

// value: an editor Homebrew installs as a cask or as a formula.
const both =
    "kind: plugin\nsummary: 'An editor.'\napp:\n    install:\n        cask: zed\n        brew: zed\n";

// value: a machine of the world beside the store, with the plugins given, the programs it holds, and what the file it
// follows declares, by key; none for a machine that follows no file.
function world(
    os: System,
    beside: Readonly<Record<string, string>>,
    holds: readonly string[],
    documents?: Readonly<Record<string, string>>,
): ReturnType<typeof inWorld> {
    const made = inWorld(
        os,
        { beside: new Map(Object.entries(beside)), store: true },
        new Map(),
        following(documents),
    );
    for (const one of holds) {
        made.held.add(one);
    }
    return made;
}

// value: a record of the proofs laid on dev's shelf: one plugin's one name, installed by the way given.
function laid(
    dev: ReturnType<typeof inWorld>,
    plugin: string,
    given: { readonly way: string; readonly name: string; readonly raw: string },
): void {
    dev.shelf.lay(
        `${plugin} on dev`,
        `{"kind":"install","machine":"dev","plugin":"${plugin}","way":"${given.way}","names":["${given.name}"],"added":["${given.name}"],"source":"${source(encoder.encode(given.raw), [])}"}`,
    );
}

function doesOf(answered: string): readonly string[] {
    return [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)].map((one) => one.groups?.does ?? '');
}

describe('typed', () => {
    afterEach(settled);

    // invariant: `plugins plan` and `plugins install` typed by hand on a machine that follows a Machinefile read that
    // file's `managers.prefer`, `managers.deny` and pins, as an apply of it would; a machine that follows no file is unruled, apt first
    // on Ubuntu by its rank (R2).
    test.each([
        ['that follows no file, apt installs it', undefined, 'with apt'],
        ['whose file says nothing of managers, apt installs it', {}, 'with apt'],
        ['whose file prefers uv, uv installs it', { managers: '{"prefer":["uv"]}' }, 'with uv'],
        ['whose file denies apt, uv installs it', { managers: '{"deny":["apt"]}' }, 'with uv'],
        [
            'whose file pins the tool to uv, uv installs it',
            { plugins: '[{"name":"@fleet/tool","via":"uv"}]' },
            'with uv',
        ],
    ])('on an Ubuntu holding uv %s, by plan and by install', async (_does, documents, by) => {
        // Given - an Ubuntu of the world that holds uv, the tool, and the file it follows, if any
        const dev = world('linux', { '@fleet/tool': tool }, ['uv'], documents);

        // When - the tool is planned, then installed, by hand
        const [, planned] = await dev.command('plugins', 'plan', '--on', 'dev', '@fleet/tool');
        const [exit, installed, refused] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            '@fleet/tool',
            '--confirm',
            '@fleet/tool',
        );

        // Then - both name the manager the policy picks
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(
            [...doesOf(planned), ...doesOf(installed)]
                .filter((one) => one.includes('@fleet/tool'))
                .map((one) => one.includes(by)),
        ).toStrictEqual([true, true]);
    });

    // invariant: `plugins move --to` a manager the file the machine follows denies for the plugin, or pins it away from,
    // is refused by name before anything is removed or run (R2); `--to brew` names Homebrew, whose formula a cask moves
    // to (R3).
    test.each([
        ['denies brew', { managers: '{"deny":["brew"]}' }, 'the file denies brew'],
        [
            'pins the editor to its cask',
            { plugins: '[{"name":"@fleet/zed","via":"cask"}]' },
            'the file pins cask',
        ],
    ])(
        'a move of a cask to brew on a Mac whose file %s is refused',
        async (_does, documents, why) => {
            // Given - a Mac whose Homebrew installed the editor as a cask, and the file it follows
            const mac = world(
                'bare macos',
                { '@fleet/zed': both },
                ['brew', 'cask:zed'],
                documents,
            );
            laid(mac, '@fleet/zed', { name: 'zed', raw: both, way: 'cask' });
            const before = mac.ran.length;

            // When - the editor is moved to Homebrew's formula
            const [exit, , refused] = await mac.command(
                'plugins',
                'move',
                '--on',
                'dev',
                '@fleet/zed',
                '--to',
                'brew',
            );

            // Then - refused by name; the cask is still there, and Homebrew was asked to change nothing
            expect([exit, refused]).toStrictEqual([
                2,
                `plugins.manager-forbidden: @fleet/zed by brew: ${why}`,
            ]);
            expect(mac.held.has('cask:zed')).toBe(true);
            expect(
                mac.ran
                    .slice(before)
                    .filter((line) => / brew (?:install|uninstall|upgrade) /u.test(line)),
            ).toStrictEqual([]);
        },
    );

    // invariant: `plugins update` never runs the upgrade of a manager the file the machine follows denies for a record's
    // plugin: refused by name before anything runs (R2).
    test('an update of a tool apt holds, on a machine whose file denies apt, is refused and runs no upgrade', async () => {
        // Given - an Ubuntu whose apt installed the tool, and a file that denies apt
        const dev = world('linux', { '@fleet/tool': tool }, ['uv', 'apt:tool'], {
            managers: '{"deny":["apt"]}',
        });
        laid(dev, '@fleet/tool', { name: 'tool', raw: tool, way: 'apt' });
        const before = dev.ran.length;

        // When - every plugin of the machine is updated
        const [exit, , refused] = await dev.command(
            'plugins',
            'update',
            '--on',
            'dev',
            '--confirm',
            'dev',
        );

        // Then - refused by name, and apt was never asked to upgrade
        expect([exit, refused]).toStrictEqual([
            2,
            'plugins.held-forbidden: @fleet/tool: held by apt; the file denies apt, and an update never runs it: remove it, then apply',
        ]);
        expect(
            dev.ran.slice(before).filter((line) => line.startsWith('apt-get install')),
        ).toStrictEqual([]);
    });

    // invariant: `managers.deny: [brew]` in the file names Homebrew whole, its casks as its formulae, as `--manager brew` does
    // (`covers`): a move never installs a cask under it, and an update never upgrades a cask under it (R2, R3).
    test('on a Mac whose file denies brew, a move of a formula to its cask is refused, and Homebrew runs nothing', async () => {
        // Given - a Mac whose Homebrew installed the editor as a formula, its file denying brew
        const mac = world('bare macos', { '@fleet/zed': both }, ['brew', 'formula:zed'], {
            managers: '{"deny":["brew"]}',
        });
        laid(mac, '@fleet/zed', { name: 'zed', raw: both, way: 'brew' });
        const before = mac.ran.length;

        // When - the editor is moved to its cask
        const [exit, , refused] = await mac.command(
            'plugins',
            'move',
            '--on',
            'dev',
            '@fleet/zed',
            '--to',
            'cask',
        );

        // Then - refused by the file's word, and Homebrew was asked to change nothing
        expect([exit, refused]).toStrictEqual([
            2,
            'plugins.manager-forbidden: @fleet/zed by cask: the file denies brew',
        ]);
        expect(mac.held.has('formula:zed')).toBe(true);
        expect(
            mac.ran
                .slice(before)
                .filter((line) => / brew (?:install|uninstall|upgrade) /u.test(line)),
        ).toStrictEqual([]);
    });

    test('on a Mac whose file denies brew, an update of a cask record is refused by the word brew', async () => {
        // Given - a Mac whose Homebrew installed the editor as a cask, its file denying brew
        const mac = world('bare macos', { '@fleet/zed': zed }, ['brew', 'cask:zed'], {
            managers: '{"deny":["brew"]}',
        });
        laid(mac, '@fleet/zed', { name: 'zed', raw: zed, way: 'cask' });
        const before = mac.ran.length;

        // When - the machine is updated
        const [exit, , refused] = await mac.command(
            'plugins',
            'update',
            '--on',
            'dev',
            '--confirm',
            'dev',
        );

        // Then - refused, the cask kept, Homebrew never asked to upgrade it
        expect([exit, refused]).toStrictEqual([
            2,
            'plugins.held-forbidden: @fleet/zed: held by cask; the file denies brew, and an update never runs it: remove it, then apply',
        ]);
        expect(
            mac.ran.slice(before).filter((line) => line.includes(' brew upgrade ')),
        ).toStrictEqual([]);
    });

    // invariant: `--manager` names a manager, and covers every key of `install:` the plugin that brings it answers to:
    // `brew`, Homebrew's, is its formulae and its casks; `cask` is the casks alone (R3).
    test.each([
        ['brew', ['--cask zed', '--formula jq']],
        ['cask', ['--cask zed']],
    ])(
        'an update with --manager %s upgrades the records of its keys',
        async (manager, upgraded) => {
            // Given - a Mac whose Homebrew installed the editor as a cask and the command as a formula
            const mac = world('bare macos', { '@fleet/jq': jq, '@fleet/zed': zed }, [
                'brew',
                'cask:zed',
                'formula:jq',
            ]);
            laid(mac, '@fleet/zed', { name: 'zed', raw: zed, way: 'cask' });
            laid(mac, '@fleet/jq', { name: 'jq', raw: jq, way: 'brew' });

            // When - the machine is updated by that manager
            const [exit, , refused] = await mac.command(
                'plugins',
                'update',
                '--on',
                'dev',
                '--manager',
                manager,
                '--confirm',
                'dev',
            );

            // Then - Homebrew upgraded exactly the records of the keys the manager covers
            expect([exit, refused]).toStrictEqual([0, '']);
            expect(
                mac.ran
                    .filter((line) => line.includes(' brew upgrade '))
                    .map((line) => line.slice(line.indexOf('--')))
                    .toSorted(),
            ).toStrictEqual(upgraded);
        },
    );
});
