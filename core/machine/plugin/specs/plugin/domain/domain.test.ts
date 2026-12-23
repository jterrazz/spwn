import { settled, ubuntu as ubuntuSystem } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { systemOf } from '../../../../../engine/specs/extensiontest/host/__setup__/systems.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { App, Manifest } from '../../../../../plugin/manifest.ts';
import { compose } from '../../../composition.ts';
import { brings, root, way } from '../../../internal/domain/method.ts';
import type { System } from '../../../internal/domain/method.ts';
import { order } from '../../../internal/domain/order.ts';
import { shared, withReceipts } from '../../../internal/domain/record.ts';
import type { Requirement } from '../../../internal/domain/record.ts';
import { resolve, unruled } from '../../../internal/domain/resolution.ts';
import { digest, Shelf } from '../__setup__/bench.ts';

// value: a Library of the proofs: what each plugin requires, by its name.
const library = new Map<string, readonly string[]>([
    ['node', ['@spwn/curl']],
    ['bun', ['@spwn/curl']],
    ['@spwn/curl', []],
    ['web', ['node', 'bun']],
    ['alone', []],
    ['broken', ['@spwn/gone']],
    ['egg', ['hen']],
    ['hen', ['egg']],
]);

function requires(name: string): readonly [readonly string[], boolean] {
    const needs = library.get(name);
    return [needs ?? [], needs !== undefined];
}

function said(run: () => unknown): readonly [unknown, string] {
    try {
        return [run(), ''];
    } catch (error) {
        return [undefined, error instanceof Error ? error.message : String(error)];
    }
}

const ubuntu: System = { families: ['debian', 'linux'], os: 'linux', ways: ['apt'] };
const mac: System = { families: [], os: 'macos', ways: [] };
const brewing: System = { families: [], os: 'macos', ways: ['brew', 'cask'] };
const tool: App = { install: { apt: ['tool', 'tool-data'], cask: 'tool' } };

describe('domain', () => {
    afterEach(settled);

    test.each([
        ['a plugin that requires nothing installs alone', ['alone'], ['alone'], ''],
        ['what a plugin requires is installed before it', ['node'], ['@spwn/curl', 'node'], ''],
        [
            'a plugin two others require is installed once, and requires are expanded',
            ['web'],
            ['@spwn/curl', 'node', 'bun', 'web'],
            '',
        ],
        [
            'plugins asked keep their order',
            ['alone', 'bun', 'node'],
            ['alone', '@spwn/curl', 'bun', 'node'],
            '',
        ],
        [
            'a plugin no source holds is refused',
            ['alone', 'gone'],
            undefined,
            'plugins.unknown: gone',
        ],
        [
            'a plugin that requires one no source holds is refused before anything',
            ['alone', 'broken'],
            undefined,
            'plugins.unknown: @spwn/gone, which broken requires',
        ],
        [
            'a ring of requires is refused, named round',
            ['egg'],
            undefined,
            'plugins.cycle: egg requires hen requires egg',
        ],
    ])('testPluginsInstallAfterWhatTheyRequireEachOnce: %s', (_does, wanted, ordered, says) => {
        // Given - the Library of the proofs

        // When - the plugins wanted are ordered
        const got = said(() => order(wanted, requires));

        // Then - each comes after what it requires, or the order is refused
        expect(got).toStrictEqual([ordered, says]);
    });

    test('testTheMethodIsTheFirstWrittenForTheSystemOfTheMachine: the way named for the system, by its manager, or a refusal', () => {
        // Given - an app with a cask for macOS and apt for Debian

        // When - a way is resolved on each system, with none for it, and with a way for every system
        const onUbuntu = resolve('tool', tool, { named: [], system: ubuntu }, unruled).method;
        const onMac = resolve('tool', tool, { named: [], system: brewing }, unruled).method;
        const none = said(() =>
            resolve('tool', { install: { cask: 'tool' } }, { named: [], system: ubuntu }, unruled),
        );
        const any = resolve(
            'tool',
            { install: { script: [{ 'installed-if': { path: ['~/x'] }, run: 'x' }] } },
            { named: [], system: ubuntu },
            unruled,
        ).method;

        // Then - each is the one named for its system
        expect([way(onUbuntu), onUbuntu.names, way(onMac), none[1], way(any)]).toStrictEqual([
            'apt',
            ['tool', 'tool-data'],
            'cask',
            'plugins.no-method: tool on linux',
            'script',
        ]);
    });

    test('testAMethodRequiresThePluginThatGivesItsWayWhereTheMachineLacksIt: a cask on a Mac with no Homebrew brings the plugin that installs casks', () => {
        // Given - a Library where one plugin brings casks and one brings bun
        const plugins = new Map<string, Manifest>([
            [
                '@spwn/homebrew',
                {
                    app: { 'installed-if': { command: 'brew' } },
                    internal: false,
                    manager: { keys: ['cask'] },
                    summary: 'brew',
                },
            ],
            [
                '@spwn/bun',
                {
                    app: { 'installed-if': { command: 'bun' } },
                    internal: false,
                    manager: { keys: ['bun'] },
                    summary: 'bun',
                },
            ],
            ['tool', { app: tool, internal: false, summary: 'tool' }],
        ]);
        const cask = resolve('tool', tool, { named: [], system: mac }, unruled).method;
        const apt = resolve('tool', tool, { named: [], system: ubuntu }, unruled).method;

        // When - each method is asked what it brings
        const bare = brings(cask, mac, plugins);
        const brewed = brings(cask, brewing, plugins);
        const onUbuntu = brings(apt, ubuntu, plugins);

        // Then - only the Mac without Homebrew needs the plugin that brings casks
        expect([bare, brewed, onUbuntu]).toStrictEqual([['@spwn/homebrew'], [], []]);
    });

    test('a formula is a way of its own: on a Mac with no Homebrew it brings the plugin that installs formulae, which a Mac with Homebrew has', () => {
        // Given - a Library where Homebrew brings casks and formulae, and an app installed by a formula on macOS
        const plugins = new Map<string, Manifest>([
            [
                '@spwn/homebrew',
                {
                    app: { 'installed-if': { command: 'brew' } },
                    internal: false,
                    manager: { keys: ['cask', 'brew'] },
                    summary: 'brew',
                },
            ],
            [
                '@spwn/casks',
                {
                    app: { 'installed-if': { command: 'casks' } },
                    internal: false,
                    manager: { keys: ['cask'] },
                    summary: 'casks',
                },
            ],
        ]);
        const jq = resolve(
            'jq',
            { install: { brew: 'jq' } },
            { named: [], system: mac },
            unruled,
        ).method;

        // When - the method is asked what it brings, on a Mac with no Homebrew and on one with it
        const bare = brings(jq, mac, plugins);
        const brewed = brings(jq, brewing, plugins);

        // Then - its way is brew, and only the Mac without Homebrew needs the plugin that brings formulae
        expect([way(jq), bare, brewed]).toStrictEqual(['brew', ['@spwn/homebrew'], []]);
    });

    // invariant: a way several plugins bring is brought by the one the setting brick's shelf would pick for a setting
    // several plugins declare: the first by name, whatever order the Library lists them in (plan amendment 202).
    test('a way two plugins of two sources bring is brought by the first of them by name, whatever order the Library lists them in', () => {
        // Given - a Library listing the store's Bun before a source's, and an app installed by Bun on Ubuntu
        const plugins = new Map<string, Manifest>([
            [
                '@spwn/bun',
                {
                    app: { 'installed-if': { command: 'bun' } },
                    internal: false,
                    manager: { keys: ['bun'] },
                    summary: 'bun',
                },
            ],
            [
                '@fleet/bun-own',
                {
                    app: { 'installed-if': { command: 'bun' } },
                    internal: false,
                    manager: { keys: ['bun'] },
                    summary: 'own',
                },
            ],
        ]);
        const byBun = resolve(
            'tool',
            { install: { bun: 'tool' } },
            { named: [], system: ubuntu },
            { deny: [], prefer: ['bun'] },
        ).method;

        // When - the method is asked what it brings on an Ubuntu with no Bun
        const brought = brings(byBun, ubuntu, plugins);

        // Then - the source's plugin, first by name, brings it
        expect(brought).toStrictEqual(['@fleet/bun-own']);
    });

    test('testAnInstallRecordsOnlyWhatTheMachineDidNotHold: git, which the image of Ubuntu holds, is the owner, and the install added only tool', async () => {
        // Given - a fresh Ubuntu of the doubled systems, read by dpkg-query
        const machine = newMachine('ubuntu', compose({ shelf: new Shelf() })).on(
            systemOf(ubuntuSystem),
        );
        const heldNames = new Set<string>();
        for (const name of ['git', 'tool']) {
            const ran = await machine.run(
                background(),
                'dpkg-query',
                '--show',
                ['--showformat=$', String.raw`{Version}\n`].join(''),
                name,
            );
            if (ran.exit === 0) {
                heldNames.add(name);
            }
        }
        const held = (name: string): boolean => heldNames.has(name);

        // When - the missing tool receives a receipt
        const names = ['git', 'tool'];
        const receipts = names
            .filter((name) => !held(name))
            .map((name) => ({ name, copy: 'copy' }));
        const record = withReceipts(
            {
                machine: 'dev',
                source: digest,
                way: 'apt',
                plugin: 'tool',
                names,
                added: [],
            },
            receipts,
        );

        // Then - only the received copy is an addition
        expect([record.names, record.added, record.receipts]).toStrictEqual([
            ['git', 'tool'],
            ['tool'],
            [{ name: 'tool', copy: 'copy' }],
        ]);
    });

    test('testARemovalKeepsWhatAnotherAppStillHolds: a package is shared only within its manager', () => {
        // Given - another app needs libtool and a different manager provides tool
        const record: Requirement = { way: 'apt', names: ['tool', 'libtool'], plugin: 'tool' };
        const other = { way: 'apt', names: ['other', 'libtool'], plugin: 'other' };
        const brew = { way: 'brew', names: ['tool'], plugin: 'mac' };

        // Then - only libtool is protected by the other apps
        expect(record.names.filter(shared(record, [record, other, brew]))).toStrictEqual([
            'libtool',
        ]);
        expect(record.names.filter(shared(record, []))).toStrictEqual([]);
    });

    // invariant: a step is an admin step when its app or its script says `sudo: true`, or when its manager installs
    // as root, as apt does, whatever the manifest says; Homebrew, Bun, uv and a script that says nothing run as the user.
    test.each([
        ['apt, with no need said', {}, { manager: 'apt' }, true],
        ['Homebrew', {}, { manager: 'brew' }, false],
        ['Bun', {}, { manager: 'bun' }, false],
        ['uv', {}, { manager: 'uv' }, false],
        ['a script that says nothing', {}, { manager: 'script' }, false],
        ['a script that runs as an administrator', {}, { manager: 'script', sudo: true }, true],
        [
            'a script of an app that runs as an administrator',
            { sudo: true },
            { manager: 'script' },
            true,
        ],
    ] as const)('a step by %s runs as root: %s', (_by, app: App, how, admin) => {
        // Given - the app and the way of the row

        // When - whether the step runs as root is read
        const got = root(app, how);

        // Then - it is an admin step exactly where its manager or a need says so
        expect(got).toBe(admin);
    });
});
