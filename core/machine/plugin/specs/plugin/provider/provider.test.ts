import { settled } from '@spwn/test/double';

import { inWorld, planOf } from '../__setup__/store.ts';

// value: a plugin beside the store that the Library cannot read: it takes a file the store does not keep.
const broken =
    "kind: plugin\nsummary: 'Broken.'\nsettings:\n    - name: theme\n      summary: 'Theme.'\n      files:\n          - from: gone.json\n            to: ~/.config/broken/gone.json\n";

// value: a plugin whose app installs by Bun, which no plugin of its Library brings to a Linux machine.
const bunned =
    "kind: plugin\nsummary: 'By bun.'\napp:\n    methods:\n        - family: linux\n          bun: tool\n";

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

    // invariant: when no plugin read brings the way a method asks, a plugin the Library could not read may be the one
    // that would: the refusal names it, as the reason the way was not found.
    test('a way no plugin read brings is refused by the plugin of the Library that could not be read', async () => {
        // Given - a fresh Ubuntu of the world whose Library holds a plugin by Bun and an unreadable plugin, and no Bun
        const dev = inWorld('linux', {
            beside: new Map([
                ['@fleet/broken', broken],
                ['@fleet/bunned', bunned],
            ]),
            store: false,
        });

        // When - the plugin by Bun is planned, no plugin of the Library bringing Bun
        const [exit, , refused] = await planOf(dev, '@fleet/bunned');

        // Then - the plan is refused, naming the plugin that could not be read
        expect(exit).not.toBe(0);
        expect(refused).toContain('@fleet/broken');
    });
});
