import { settled } from '@spwn/test/double';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { rusted } from '../../../internal/domain/rusted.ts';
import { forgotten, ground } from './__setup__/rustup.ts';

const plugin = '@fleet/tool';

describe('unset', () => {
    afterEach(settled);

    afterAll(forgotten);

    // invariant: `rustup default none` is a person's choice: no later step makes a toolchain the default again.
    test('a default a person took away stays away, and the toolchain still goes with its tool', () => {
        // Given - a toolchain Spwn placed, then no default
        const one = ground();
        one.carry(rusted.put(plugin));
        one.run(['rustup', 'default', 'none']);
        const settings = () => one.run(['/bin/cat', join(one.home, '.rustup/settings.toml')]);
        const before = settings();

        // When - Spwn looks, its step runs all the same, and the tool is later removed
        const state = one.run(rusted.asks);
        const put = one.carry(rusted.put(plugin));
        const after = [one.run(rusted.asks), settings() === before];
        const back = one.carry(rusted.back(plugin));

        // Then - nothing chose for the person, and nothing of Spwn is left
        expect([state, put, after, back]).toStrictEqual(['unset', '', ['unset', true], '']);
        expect(rusted.met(plugin, 'unset')).toContain('no default toolchain, as you chose');
        expect(existsSync(join(one.home, '.rustup'))).toBe(false);
    });

    test('a toolchain whose default rustup refused is cut, and the next step chooses it', () => {
        // Given - a rustup that takes the toolchain and refuses to make it the default
        const one = ground();
        const refusing = rusted
            .put(plugin)
            .run()
            .map((word) => word.replaceAll(/rustup default "[^"]+"/gu, 'false'));

        // When - that step runs, then a whole one
        const put = one.run(refusing);
        const state = one.run(rusted.asks);
        const again = one.carry(rusted.put(plugin));

        // Then - it was never a choice
        expect([put, state, again, one.run(rusted.asks)]).toStrictEqual([
            'failed',
            'cut',
            '',
            'placed',
        ]);
    });
});
