import { settled } from '@spwn/test/double';

import { inWorld, planOf } from '../__setup__/store.ts';

// value: a plugin beside the store that the Library cannot read: it takes a file the store does not keep.
const broken =
    "kind: plugin\nsummary: 'Broken.'\nsettings:\n    - name: theme\n      summary: 'Theme.'\n      files:\n          - from: gone.json\n            to: ~/.config/broken/gone.json\n";

// value: a plugin whose app installs by Bun, which no plugin of its Library brings to a Linux machine.
const bunned = "kind: plugin\nsummary: 'By bun.'\napp:\n    install:\n        bun: tool\n";

describe('provider', () => {
    afterEach(settled);

    // invariant: the plugin that brings a way a machine lacks is searched among the plugins of the Library it can read;
    // one it cannot read, which brings nothing the plan asks, never fails the plan (MF day M1, plan amendment 198).
    test('agent-browser plans on Linux, its Bun brought by the store, beside a plugin of the Library that cannot be read', async () => {
        // Given - a fresh Ubuntu of the world, whose Library holds the store and an unreadable plugin beside it
        const dev = inWorld('linux', { beside: new Map([['@spwn/broken', broken]]), store: true });

        // When - agent-browser is planned on it
        const [exit, answered, refused] = await planOf(dev, '@spwn/agent-browser');

        // Then - the plan answers: Bun's script first, then agent-browser by Bun, and the unreadable plugin is not named
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(answered).toContain('@spwn/bun');
        expect(answered).toContain('agent-browser');
        expect(answered).not.toContain('@spwn/broken');
    });

    // invariant: a manager the machine lacks, which no system gives, is brought only when a file of the plan names a
    // plugin that brings it; with none naming it the plan is refused with each candidate and why, and no plugin of the
    // Library, read or not, is searched for one (ADR-022).
    test('a plugin by Bun that no file of the plan brings Bun to is refused, its candidates named', async () => {
        // Given - a fresh Ubuntu of the world whose Library holds a plugin by Bun and an unreadable plugin, and no Bun
        const dev = inWorld('linux', {
            beside: new Map([
                ['@fleet/broken', broken],
                ['@fleet/bunned', bunned],
            ]),
            store: false,
        });

        // When - the plugin by Bun is planned, nothing of the plan bringing Bun
        const [exit, , refused] = await planOf(dev, '@fleet/bunned');

        // Then - refused for want of a manager, and the unreadable plugin is not named
        expect([exit, refused.includes('@fleet/broken')]).toStrictEqual([2, false]);
        expect(refused).toContain(
            'plugins.no-manager: @fleet/bunned on linux: bun: it is not on the machine, and no file names it under `managers.prefer` or `via:`',
        );
    });
});
