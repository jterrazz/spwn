import { describe, expect, test } from 'vitest';

import { actOf } from '../acts.ts';
import { commandOf } from '../commands.ts';
import { call, engine } from './engine.ts';

const every = (): boolean => true;

describe('eased', () => {
    test.each([
        [
            call('storage.free', { device: 'This Mac', folder: '.cache' }),
            'spwn-next storage free --on "This Mac" --folder .cache --yes',
        ],
        [
            call('storage.free', { device: 'This Mac', folder: 'images' }),
            'spwn-next storage free --on "This Mac" --folder images --yes',
        ],
        [
            call('storage.move', { on: 'dev', plugin: 'npm' }),
            'spwn-next storage move npm --on dev --confirm npm',
        ],
        [
            call('accounts.sign-out', { account: 'gh', on: 'dev' }),
            'spwn-next accounts sign-out gh --on dev --yes',
        ],
        [
            call('automations.remove', { label: 'com.example.sync', on: 'dev' }),
            'spwn-next automations remove com.example.sync --on dev --confirm com.example.sync',
        ],
        [
            call('plugins.update', { on: 'dev', plugin: '@spwn/git @spwn/node' }),
            'spwn-next plugins update "@spwn/git @spwn/node" --on dev --confirm "@spwn/git @spwn/node"',
        ],
        [call('sources.remove', { name: 'fleet' }), 'spwn-next sources remove fleet --yes'],
        [call('sources.update', { name: 'fleet' }), 'spwn-next sources update fleet'],
        [
            call('ports.unshare', { on: 'dev', port: '3000' }),
            'spwn-next ports unshare 3000 --on dev',
        ],
        [
            call('extensions.off', { extension: 'storage', on: 'dev' }),
            'spwn-next extensions off storage --machine dev',
        ],
    ] as const)('%o prints the line its confirmation ends with', (asked, line) => {
        // Given - the call of this row
        // Then - the exact line, on a source that carries every call
        expect(commandOf(asked, every)).toStrictEqual({ line });
    });

    test('what cannot be undone asks for its name, and the rest a plain yes', () => {
        // Given - the acts of the tabs on domekitchen-linux, and the one folder of this Mac
        const on = 'domekitchen-linux';
        const acts = [
            call('storage.free', { device: 'mac-mini', folder: '.cache' }),
            call('storage.free', { device: 'mac-mini', folder: 'images' }),
            call('storage.free', { device: on }),
            call('storage.move', { on, plugin: 'npm' }),
            call('automations.remove', { label: 'com.example.sync', on }),
            call('accounts.sign-out', { account: 'gh', on }),
            call('ports.unshare', { on, port: '3100' }),
        ].map((one) => actOf(one, engine, every));

        // Then - the name typed, and the red button only where something goes for good
        expect(acts.map((act) => [act.typed, act.danger])).toStrictEqual([
            ['.cache', true],
            [undefined, false],
            [undefined, false],
            ['npm', false],
            ['com.example.sync', true],
            [undefined, false],
            [undefined, false],
        ]);
    });
});
