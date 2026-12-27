import { effect as firewall } from '../../../machines/plugins/firewall/effect.ts';
import { effect as neverSleeps } from '../../../machines/plugins/never-sleeps/effect.ts';
import { effect as restartAfterPowerCut } from '../../../machines/plugins/restart-after-power-cut/effect.ts';
import { refusal } from '../../__setup__/said.ts';

// value: the three admin settings of the store, each by its name.
const admins = [neverSleeps(), restartAfterPowerCut(), firewall()];

describe('rooted', () => {
    // invariant: each admin setting of the store sets `on` by one admin step and takes it back by another, each a script
    // run by `/bin/sh`'s absolute path that names its program by its absolute path and keeps what the Mac held before in
    // a file only root writes, the files it writes said; it may change This Mac, and is sound.
    test('each admin setting is one admin script by its program, and its undo another, the state before kept', () => {
        // Given - the three admin settings of the store

        // When - each is read for `on`, and for its taking back
        const read = admins.map((one) => ({
            admin: one.admin,
            name: one.name,
            set: (one.set?.('on') ?? []).map((step) => [
                step.root(),
                step.run().slice(0, 2),
                step.files(),
            ]),
            sound: one.sound(),
            thisMac: one.thisMac,
            undo: one.undo.map((step) => [step.root(), step.run().slice(0, 2), step.files()]),
        }));
        const scripts = admins.map((one) =>
            [...(one.set?.('on') ?? []), ...one.undo].map((step) => step.run()[2] ?? ''),
        );

        // Then - each a script as root, naming pmset, systemsetup and the firewall's own tool, and its kept file
        const power = '/Library/Preferences/com.apple.PowerManagement.plist';
        const network = [
            '/Library/Preferences/com.apple.networkextension.plist',
            '/Library/Preferences/com.apple.networkextension.necp.plist',
        ];
        const sh = ['/bin/sh', '-c'];
        const sleeps = [power, '/var/db/spwn/settings/never-sleeps.before'];
        const restarts = [power, '/var/db/spwn/settings/restart-after-power-cut.before'];
        const fire = [...network, '/var/db/spwn/settings/firewall.before'];
        expect(read).toStrictEqual([
            {
                admin: true,
                name: 'never-sleeps',
                set: [[true, sh, sleeps]],
                sound: undefined,
                thisMac: true,
                undo: [[true, sh, sleeps]],
            },
            {
                admin: true,
                name: 'restart-after-power-cut',
                set: [[true, sh, restarts]],
                sound: undefined,
                thisMac: true,
                undo: [[true, sh, restarts]],
            },
            {
                admin: true,
                name: 'firewall',
                set: [[true, sh, fire]],
                sound: undefined,
                thisMac: true,
                undo: [[true, sh, fire]],
            },
        ]);
        expect(
            scripts.map((both) =>
                both.map((script) => [
                    /'(?<program>\/usr\/[^']+)'/u.exec(script)?.groups?.program,
                    /b='(?<kept>[^']+)'/u.exec(script)?.groups?.kept,
                ]),
            ),
        ).toStrictEqual([
            [
                ['/usr/bin/pmset', sleeps[1]],
                ['/usr/bin/pmset', sleeps[1]],
            ],
            [
                ['/usr/sbin/systemsetup', restarts[1]],
                ['/usr/sbin/systemsetup', restarts[1]],
            ],
            [
                ['/usr/libexec/ApplicationFirewall/socketfilterfw', fire[2]],
                ['/usr/libexec/ApplicationFirewall/socketfilterfw', fire[2]],
            ],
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
