import { restartOf } from '@spwn/core/plugin';

import { effect } from '../../../plugins/dock/effect.ts';
import { refusal } from '../../__setup__/said.ts';

describe('spaced', () => {
    test('the Dock is written in order, a gap by its own map, then restarted by a step of its own', () => {
        // Given - a Dock of apps and gaps, as a Machinefile's `settings: dock: apps:` hands it, keys sorted
        const value = JSON.stringify({
            apps: [
                'Zed',
                { spacer: 'full' },
                'Final Cut Pro',
                { spacer: 'small' },
                'System Settings',
            ],
        });

        // When - its steps are read
        const steps = effect().set?.(value) ?? [];

        // Then - each item one word in order, an app called spacer still an app, then the Dock's one shared restart
        expect(steps.map((step) => step.run().slice(4))).toStrictEqual([
            ['app:Zed', 'spacer:full', 'app:Final Cut Pro', 'spacer:small', 'app:System Settings'],
            ['Dock'],
        ]);
        expect(steps.map((step) => restartOf(step))).toStrictEqual([undefined, 'Dock']);
        expect(
            effect()
                .set?.(JSON.stringify({ apps: ['spacer'] }))?.[0]
                ?.run()
                .slice(4),
        ).toStrictEqual(['app:spacer']);
        expect(steps[0]?.does()).toBe(
            'write the Dock, left to right: Zed, a full spacer, Final Cut Pro, a small spacer, System Settings',
        );
        expect(steps[0]?.files()).toStrictEqual([
            'Library/Preferences/com.apple.dock.plist',
            '.config/dock-spwn/persistent-apps.plist',
        ]);
    });

    test('a Dock of another shape, an app named with markup, or a gap of no width is refused in a sentence', () => {
        // Given - values that are no Dock
        const values = [
            'Zed',
            JSON.stringify(['Zed']),
            JSON.stringify({ apps: ['Zed'], autohide: true }),
            JSON.stringify({ apps: ['<string>x</string>'] }),
            JSON.stringify({ apps: [{ spacer: 'wide' }] }),
            JSON.stringify({ apps: [{ spacer: 'full', app: 'Zed' }] }),
        ];

        // When - each is handed to the effect
        const said = values.map((value) => refusal(() => effect().set?.(value)));

        // Then - each is refused, and an app's name rides only as plain text
        expect(said).toStrictEqual([
            'it is no Dock: `apps:`, a list of apps and spacers',
            'it is no Dock: `apps:`, a list of apps and spacers, and no other key',
            'it is no Dock: `apps:`, a list of apps and spacers, and no other key',
            "item 1 of `apps` is no app's name: letters, digits, spaces and `._+()-`, as its bundle is named",
            "item 1 of `apps` is neither an app's name nor `{ spacer: full }` or `{ spacer: small }`",
            "item 1 of `apps` is neither an app's name nor `{ spacer: full }` or `{ spacer: small }`",
        ]);
    });

    test('the undo gives the Dock back, then restarts it', () => {
        // Given - the steps that take the Dock back
        const { undo } = effect();

        // Then - the Dock as it was is given back, then the Dock restarts
        expect(undo.map((step) => restartOf(step))).toStrictEqual([undefined, 'Dock']);
        expect(effect().sound()).toBeUndefined();
    });
});
