import { effect as firewall } from '../../../plugins/firewall/effect.ts';
import { effect as neverSleeps } from '../../../plugins/never-sleeps/effect.ts';
import { effect as restartAfterPowerCut } from '../../../plugins/restart-after-power-cut/effect.ts';
import { refusal } from '../../__setup__/said.ts';

// value: the three admin settings of the store, each by its name.
const admins = [neverSleeps(), restartAfterPowerCut(), firewall()];

describe('rooted', () => {
    // invariant: each admin setting of the store sets `on` by one admin step and takes it back by another, each its
    // program's exact command by its absolute path, the files it writes said; it may change This Mac, and is sound.
    test('each admin setting is one admin step by its exact command, and its undo another', () => {
        // Given - the three admin settings of the store

        // When - each is read for `on`, and for its taking back
        const read = admins.map((one) => ({
            admin: one.admin,
            name: one.name,
            set: (one.set?.('on') ?? []).map((step) => [step.root(), step.run(), step.files()]),
            sound: one.sound(),
            thisMac: one.thisMac,
            undo: one.undo.map((step) => [step.root(), step.run()]),
        }));

        // Then - the commands are pmset, systemsetup and the firewall's own tool, each as root
        expect(read).toStrictEqual([
            {
                admin: true,
                name: 'never-sleeps',
                set: [
                    [
                        true,
                        ['/usr/bin/pmset', '-a', 'sleep', '0'],
                        ['/Library/Preferences/com.apple.PowerManagement.plist'],
                    ],
                ],
                sound: undefined,
                thisMac: true,
                undo: [[true, ['/usr/bin/pmset', '-a', 'sleep', '1']]],
            },
            {
                admin: true,
                name: 'restart-after-power-cut',
                set: [
                    [
                        true,
                        ['/usr/sbin/systemsetup', '-setrestartpowerfailure', 'on'],
                        ['/Library/Preferences/com.apple.PowerManagement.plist'],
                    ],
                ],
                sound: undefined,
                thisMac: true,
                undo: [[true, ['/usr/sbin/systemsetup', '-setrestartpowerfailure', 'off']]],
            },
            {
                admin: true,
                name: 'firewall',
                set: [
                    [
                        true,
                        [
                            '/usr/libexec/ApplicationFirewall/socketfilterfw',
                            '--setglobalstate',
                            'on',
                        ],
                        [
                            '/Library/Preferences/com.apple.networkextension.plist',
                            '/Library/Preferences/com.apple.networkextension.necp.plist',
                        ],
                    ],
                ],
                sound: undefined,
                thisMac: true,
                undo: [
                    [
                        true,
                        [
                            '/usr/libexec/ApplicationFirewall/socketfilterfw',
                            '--setglobalstate',
                            'off',
                        ],
                    ],
                ],
            },
        ]);
    });

    // invariant: an admin setting takes `on` alone; any other value is refused in a sentence that says how to undo it.
    test('a value other than on is refused in a sentence', () => {
        // Given - the value `off`, which none takes

        // When - each is handed it
        const said = admins.map((one) => refusal(() => one.set?.('off')));

        // Then - each refuses, naming the taking back
        expect(said).toStrictEqual([
            'it takes `on` alone: take the setting back to let the Mac sleep',
            'it takes `on` alone: take the setting back to leave the Mac off after a cut',
            'it takes `on` alone: take the setting back to turn the firewall off',
        ]);
    });
});
