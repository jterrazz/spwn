import { settled } from '@spwn/test/double';

import { filesAt } from '../../../../../engine/__tests__/extensiontest/home.ts';
import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { doorOf, motd, read, seed } from '../../../__tests__/setting/proofs.ts';
import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import { compose, over } from '../../../composition.ts';

const carry = async () => await Promise.reject(new Error('no root'));

describe('preflight', () => {
    afterEach(settled);

    test('a supplied guest home gets only the reviewed lines, with bounded opaque previews', async () => {
        // Given - the project and guest contain different text
        const home = seed({ '.motd': 'guest\n' });
        const project = seed({ '.motd': 'project\n' });
        const part = compose(await filesAt(project), [motd], { homes: doorOf(home) });
        const dev = newMachine('dev', part);
        const prepare = part.keys?.[0]?.prepare;
        if (!prepare) {
            throw new Error('missing key');
        }
        const planOf = async (value: string) =>
            await prepare(background(), dev, JSON.stringify({ motd: value }), []);
        const first = await planOf('hello');
        await first.carry?.(background(), carry);
        const next = await planOf('bye');
        const large = await planOf('x'.repeat(4096));
        const before = read(home, '.motd')[0];
        await next.carry?.(background(), carry);

        // Then - the exact change matches the write with no unrelated lines disclosed
        expect(next.steps[0]?.does()).toBe('set motd to bye\n.motd\n- hello\n+ bye');
        expect(large.steps[0]?.unknown()[0]).toContain('too large');
        expect(large.steps[0]?.does().length).toBeLessThan(256);
        expect(read(home, '.motd')[0]).toBe(before.replace('hello', 'bye'));
        expect(read(project, '.motd')[0]).toBe('project\n');
    });

    test('opaque bytes cannot be rewritten as managed text', async () => {
        // Given - a file with a NUL
        const home = seed({ '.motd': 'a\u0000b' });
        const store = new Store();
        const part = over(store, store, doorOf(home), [motd]);
        const dev = newMachine('dev', part);
        const [exit] = await dev.command('settings', 'set', '--on', 'dev', 'motd', 'hi');

        // Then - no bytes were lost
        expect([exit === 0, read(home, '.motd')[0]]).toStrictEqual([false, 'a\u0000b']);
    });
});
