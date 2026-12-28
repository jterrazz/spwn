import { settled } from '@spwn/test/double';

import { asMac, Limits } from '../../../__tests__/plugin/mac.adapter.ts';
import { recordedAs } from '../../../__tests__/plugin/recorded.ts';
import { following, inWorld } from '../../../__tests__/plugin/store.ts';

const url = 'https://get.example/viewer.pkg';
const viewer = `kind: plugin\nsummary: 'A viewer.'\napp:\n    bundle: Viewer\n    installed-if: { path: [/Applications/Older.app, /Applications/Viewer.app] }\n    install:\n        pkg: { url: '${url}' }\n`;
// value: a plugin that asks for an app of the App Store.
const editing =
    "kind: plugin\nsummary: 'Editing.'\nrequires: ['@spwn/final-cut-pro']\napp:\n    install:\n        apt: [editing]\n";
const both = viewer.replace('install:\n', 'install:\n        cask: viewer\n');

function mac(
    holds: readonly string[],
    file = viewer,
    limits = new Limits(),
    declares?: Readonly<Record<string, string>>,
): ReturnType<typeof inWorld> {
    const beside = new Map([
        ['@fleet/viewer', file],
        ['@fleet/editing', editing],
    ]);
    const library = { beside, store: true, wait: limits.wait };
    const packs = new Map([
        ['@fleet/films', "summary: 'Films.'\nplugins: ['@spwn/final-cut-pro']\n"],
    ]);
    const dev = asMac(inWorld('macos', library, packs, following(declares)), '27.2.1', {
        limits,
    });
    for (const one of holds) {
        dev.held.add(one);
    }
    return dev;
}

const there = 'path:/Applications/Viewer.app';
const packaged = 'package:/Applications/Viewer.app=com.example.viewer@4.2';

const editor = {
    from: 'the App Store',
    name: 'Final Cut Pro',
    plugin: '@spwn/final-cut-pro',
    remove: 'move it from Applications to the Trash',
    update: 'open the App Store, then Updates',
    version: '11.1',
};
const shown = {
    from: 'the installer package com.example.viewer',
    name: 'Viewer',
    plugin: '@fleet/viewer',
    remove: 'follow what its maker says: macOS cannot remove an installer package',
    update: `use its own update, or install the package of its maker again: ${url}`,
    version: '4.2',
};

async function listed(dev: ReturnType<typeof inWorld>): Promise<unknown> {
    const [exit, answered] = await dev.command('plugins', 'list', '--on', 'dev', '--all');
    expect(exit).toBe(0);
    return JSON.parse(answered);
}

describe('apart', () => {
    afterEach(settled);

    test('the apps of the App Store and of installer packages are listed, each with what a person does', async () => {
        // Given - a Mac with an app of each, and no record of either
        const dev = mac(['mas', 'mas-app:424389933@11.1', there, packaged]);

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - both are there, by name, version and origin
        expect(list).toStrictEqual({ apps: [editor, shown], machine: 'This Mac', plugins: [] });
    });

    test('a Mac with none of them lists none and says nothing', async () => {
        // Given - a Mac with mas, and neither app
        const dev = mac(['mas']);

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - there is no list of apps
        expect(list).toStrictEqual({ machine: 'This Mac', plugins: [] });
    });

    // value: each way a list is not read, and the line that says so.
    const packages = 'Not read: the installer packages of Viewer: ';
    const every = 'Not read: the installer packages of Viewer, homebrew: ';
    const store = 'Not read: the apps of the App Store: ';

    test.each([
        [
            'a mas that never answers',
            ['mas', 'hangs:mas list'],
            `${store}mas gave no answer in 5 seconds`,
        ],
        [
            'a pkgutil that fails',
            ['mas', there, 'pkgutil-fails'],
            `${packages}pkgutil ended with 1, saying pkgutil: no receipts`,
        ],
        [
            'a pkgutil that answers half',
            ['mas', there, 'pkgutil-half'],
            `${packages}pkgutil gave only a part of its answer`,
        ],
        [
            'a pkgutil that cannot run',
            ['mas', there, 'pkgutil-throws'],
            `${every}pkgutil could not run: the guest agent is gone`,
        ],
        [
            'a pkgutil that never answers',
            ['mas', there, 'hangs:pkgutil'],
            `${every}pkgutil gave no answer in 5 seconds`,
        ],
    ])('%s is said on one line, never taken for none', async (_what, holds, says) => {
        // Given - a Mac in that state
        const dev = mac(holds);

        // When - its plugins are listed, which ends as a list does
        const list = await listed(dev);

        // Then - one line names the list and why
        expect(list).toStrictEqual({ machine: 'This Mac', notices: [says], plugins: [] });
    });

    test.each([
        ['follows no file', undefined],
        ['follows one that names no app of the App Store', { plugins: '["@fleet/viewer"]' }],
    ])('a Mac with no mas that %s says nothing of the App Store', async (_what, declares) => {
        // Given - that Mac
        const dev = mac([], viewer, new Limits(), declares);

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - no line speaks of a list nobody needs
        expect(JSON.stringify(list)).not.toContain('App Store');
    });

    test.each([
        ['its Machinefile names an app of the App Store', { plugins: '["@spwn/final-cut-pro"]' }],
        ['a pack of its Machinefile holds one', { packs: '["@fleet/films"]' }],
        ['its Machinefile names one by its short name', { plugins: '["final-cut-pro"]' }],
    ])('a Mac with no mas says so when %s', async (_what, declares) => {
        // Given - that Mac
        const dev = mac([], viewer, new Limits(), declares);

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - the list that was not read is named
        expect(JSON.stringify(list)).toContain(`${store}mas, which lists them, is not installed`);
    });

    test('a Mac with no mas says so when a plugin installed on it asks for an app of the App Store', async () => {
        // Given - that plugin, as its record keeps it
        const dev = mac([]);
        const record = recordedAs('@fleet/editing', editing, { names: ['editing'], way: 'apt' });
        const here = record.replace('"machine":"dev"', '"machine":"This Mac"');
        dev.shelf.lay('@fleet/editing on This Mac', here);

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - the list that was not read is named
        expect(JSON.stringify(list)).toContain(`${store}mas, which lists them, is not installed`);
    });

    test('mas and pkgutil are asked at once, never one after the other', async () => {
        // Given - a Mac where neither answers
        const limits = new Limits();
        const dev = mac(['mas', there, 'hangs:mas list', 'hangs:pkgutil'], viewer, limits);

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - both are said, and every limit ran together: the App Store's, and one for each of the two packages
        expect(list).toMatchObject({ notices: [expect.any(String), expect.any(String)] });
        expect(limits.most).toBe(3);
    });

    test('a removal of an app whose list was not read says so, and never that it is not installed', async () => {
        // Given - a Mac with no mas
        const dev = mac([]);

        // When - an app of the App Store is removed
        const [exit, answered] = await dev.command(
            'plugins',
            'remove',
            '--on',
            'dev',
            editor.plugin,
            '--confirm',
            editor.plugin,
        );

        // Then - nothing ran, and the list that was not read is named
        expect([exit, JSON.parse(answered)]).toStrictEqual([
            0,
            {
                machine: 'This Mac',
                notices: [`${store}mas, which lists them, is not installed`],
                steps: [],
            },
        ]);
    });

    test('a name with letters a terminal obeys is shown without them', async () => {
        // Given - a package whose id clears the screen, and hides a part of itself
        const dev = mac([
            'mas',
            there,
            'package:/Applications/Viewer.app=com.\u001B[2Jexample.\u202Eviewer\u0007@4.2',
        ]);

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - its plain letters alone are left
        expect(list).toMatchObject({ apps: [{ from: shown.from }] });
    });

    test('an app macOS names no package for has an unknown origin and no version', async () => {
        // Given - the app, put there by nobody knows what
        const dev = mac(['mas', there]);

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - neither is made up
        const { version: _version, ...known } = shown;
        expect(list).toStrictEqual({
            apps: [{ ...known, from: 'not known' }],
            machine: 'This Mac',
            plugins: [],
        });
    });

    test('an app that has another way and no package is not said to come from one', async () => {
        // Given - the app, whose plugin installs it by Homebrew as well
        const dev = mac(['mas', there], both);

        // Then - it is not listed here
        const list = await listed(dev);
        expect(list).toStrictEqual({ machine: 'This Mac', plugins: [] });
    });

    test('an App Store that cannot give its list is said, and the packages are still listed', async () => {
        // Given - a mas that fails
        const dev = mac(['mas', there, packaged]);
        dev.fails.add('mas list');

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - the gap is said beside what was read
        expect(list).toMatchObject({
            apps: [shown],
            notices: ['Not read: the apps of the App Store: mas ended with 100'],
        });
    });

    test.each([
        ['remove', '@fleet/viewer', shown],
        ['update', '@fleet/viewer', shown],
        ['remove', '@spwn/final-cut-pro', editor],
        ['update', '@spwn/final-cut-pro', editor],
    ])('%s of %s runs nothing and says how a person does it', async (verb, plugin, app) => {
        // Given - a Mac with both apps
        const dev = mac(['mas', 'mas-app:424389933@11.1', there, packaged]);
        const held = [...dev.held];

        // When - the act is asked on the word of its owner
        const [exit, answered, refused] = await dev.command(
            'plugins',
            verb,
            '--on',
            'dev',
            plugin,
            '--confirm',
            plugin,
        );

        // Then - no step, one sentence with both ways, and the Mac as it was
        expect([exit, refused, [...dev.held]]).toStrictEqual([0, '', held]);
        expect(JSON.parse(answered)).toStrictEqual({
            machine: 'This Mac',
            notices: [
                `${plugin}: ${app.name} ${app.version} stays. It comes from ${app.from}, and Spwn can install it but neither update nor remove it. To update it, ${app.update}. To remove it, ${app.remove}`,
            ],
            steps: [],
        });
    });
});
