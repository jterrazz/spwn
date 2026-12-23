import { settled } from '@spwn/test/double';

import { asMac } from '../__setup__/mac.adapter.ts';
import { inWorld } from '../__setup__/store.ts';

const url = 'https://get.example/viewer.pkg';
const viewer = `kind: plugin\nsummary: 'A viewer.'\napp:\n    bundle: Viewer\n    installed-if: { path: /Applications/Viewer.app }\n    install:\n        pkg: { url: '${url}' }\n`;
const both = viewer.replace('install:\n', 'install:\n        cask: viewer\n');

function mac(holds: readonly string[], file = viewer): ReturnType<typeof inWorld> {
    const dev = asMac(
        inWorld('macos', { beside: new Map([['@fleet/viewer', file]]), store: true }),
        '27.2.1',
    );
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
        expect(list).toStrictEqual({ apps: [editor, shown], machine: 'dev', plugins: [] });
    });

    test('a Mac with none of them, and no mas, lists none and says nothing', async () => {
        // Given - a Mac with neither
        const dev = mac([]);

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - there is no list of apps
        expect(list).toStrictEqual({ machine: 'dev', plugins: [] });
    });

    test('an app macOS names no package for has an unknown origin and no version', async () => {
        // Given - the app, put there by nobody knows what
        const dev = mac([there]);

        // When - its plugins are listed
        const list = await listed(dev);

        // Then - neither is made up
        const { version: _version, ...known } = shown;
        expect(list).toStrictEqual({
            apps: [{ ...known, from: 'not known: macOS names no installer package for it' }],
            machine: 'dev',
            plugins: [],
        });
    });

    test('an app that has another way and no package is not said to come from one', async () => {
        // Given - the app, whose plugin installs it by Homebrew as well
        const dev = mac([there], both);

        // Then - it is not listed here
        const list = await listed(dev);
        expect(list).toStrictEqual({ machine: 'dev', plugins: [] });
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
            notices: [expect.stringContaining('The apps of the App Store could not be listed: ')],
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
            machine: 'dev',
            notices: [
                `${plugin}: ${app.name} ${app.version} stays. It comes from ${app.from}, and Spwn can install it but neither update nor remove it. To update it, ${app.update}. To remove it, ${app.remove}`,
            ],
            steps: [],
        });
    });
});
