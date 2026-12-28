import { settled } from '@spwn/test/double';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { strict } from '../../../../../extension/strict.ts';
import { installing, removal } from '../../../__tests__/plugin/bench.ts';
import { chosen, forgotten, ground } from '../../../__tests__/plugin/ownership/rustup.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import { planned } from '../../../contract/documents.ts';
import { rusted } from '../../../internal/domain/rusted.ts';

const plugin = '@fleet/tool';
const rust = '@spwn/rustup';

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

    // invariant: a Spwn before this one left no word of the default it made, nor of one rustup refused: neither is told a
    // choice, and nothing is changed.
    test('no default over a toolchain nothing says Spwn chose is left to the person', () => {
        // Given - a toolchain Spwn's folder does not vouch for, with no default
        const one = ground();
        one.carry(rusted.put(plugin));
        one.run(['rustup', 'default', 'none']);
        writeFileSync(join(one.home, '.rustup/toolchains', chosen, '.spwn'), 'made\n');

        // When - Spwn looks, its step runs all the same, and the tool is later removed
        const state = one.run(rusted.asks);
        const put = one.carry(rusted.put(plugin));
        const after = one.run(rusted.asks);
        const back = one.carry(rusted.back(plugin));

        // Then - nothing chose for the person, and nothing of Spwn is left
        expect([state, put, after, back]).toStrictEqual(['untold', '', 'untold', '']);
        expect(existsSync(join(one.home, '.rustup'))).toBe(false);
    });

    test('the plan of a tool with no default says that Spwn cannot tell why, and its removal takes the toolchain back', async () => {
        // Given - a Linux whose toolchain no file of Spwn vouches for has no default
        const dev = inWorld('linux');
        await dev.command(...installing(rust));
        dev.held.delete('rust:spwn');
        dev.held.add('rust:untold');

        // When - it is planned, then removed
        const [, plan] = await planOf(dev, rust);
        await dev.command(...removal(rust));

        // Then - its plan has no step, and nothing of Spwn is left
        expect(strict(plan, planned).steps).toStrictEqual([]);
        expect(plan).toContain('Spwn cannot tell whether you chose that');
        expect(dev.held.has('rust:untold')).toBe(false);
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
