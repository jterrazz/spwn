import { settled } from '@spwn/test/double';

import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import type { Declared } from '../../../internal/application/gateway/gateway.ts';

describe('managers', () => {
    afterEach(settled);

    // invariant: a command typed by hand on a machine that follows a file reads `managers` by its leaves, so the chain
    // gives each of `prefer` and `deny` from the nearest file that writes it, as a plan of the file reads them; every
    // other key it reads is read as written.
    test('the brick asks the followed file for managers by its leaves, and for every other key whole', async () => {
        // Given - an Ubuntu of the world following a file, whose reader notes how each key is asked
        const asked: [string, boolean][] = [];
        const declared: Declared = async (_context, _machine, key, leaves = false) => {
            asked.push([key, leaves]);
            return await Promise.resolve(['Machinefile', '', true] as const);
        };
        const tool = "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n";
        const dev = inWorld(
            'linux',
            { beside: new Map([['@fleet/tool', tool]]), store: true },
            new Map(),
            declared,
        );

        // When - a plugin is planned by hand
        await planOf(dev, '@fleet/tool');

        // Then - managers was asked by its leaves, each other key whole
        expect(Object.fromEntries(asked)).toStrictEqual({
            accounts: false,
            managers: true,
            packs: false,
            plugins: false,
        });
    });
});
