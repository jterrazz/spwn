import { settled } from '@spwn/test/double';

import { filesAt } from '../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose, over } from '../../../composition.ts';
import { doorOf, fails, motd, overwrite, read, seed } from '../__setup__/proofs.ts';
import { Store } from '../__setup__/shelf.adapter.ts';

const carry = async () => await Promise.reject(new Error('no root'));

describe('preflight', () => {
    afterEach(settled);

    test.each([
        ['outside\n', 'settings.deleted-block'],
        [
            '# >>> spwn setting motd >>>\nedit\n# <<< spwn setting motd <<<\n',
            'settings.owners-block',
        ],
        ['# >>> spwn setting motd >>>\n', 'settings.damaged-block'],
    ])('previews reject drift before either set or undo for %s', async (text, code) => {
        // Given - a kept value whose managed block has changed
        const home = seed({ '.motd': 'outside\n' });
        const store = new Store();
        const part = over(store, store, doorOf(home), [motd]);
        const dev = newMachine('dev', part);
        const [exit] = await dev.command('settings', 'set', '--on', 'dev', 'motd', 'hi');
        overwrite(home, '.motd', text);

        // Then - both previews leave the bytes and value alone
        const prepare = part.keys?.[0]?.prepare;
        if (!prepare) {
            throw new Error('missing settings key');
        }
        const same = await prepare(background(), dev, '{"motd":"hi"}', []).then(() => '', fails);
        const undo = await prepare(background(), dev, '{}', ['motd']).then(() => '', fails);
        expect([
            exit,
            same.split(':')[0],
            undo.split(':')[0],
            read(home, '.motd')[0],
            await store.get('dev', 'motd'),
        ]).toStrictEqual([0, code, code, text, ['hi', true]]);
    });

    test('a shipped key refuses a guest block without a scoped home before planning it', async () => {
        // Given - no home gateway, with an unrelated project
        const project = seed({ '.motd': 'project\n' });
        const door = await filesAt(project);
        const part = compose(door, [motd], {});
        const dev = newMachine('dev', part);
        const key = part.keys?.[0];

        // Then - planning fails and leaves the project alone
        const why = await key
            ?.prepare?.(background(), dev, '{"motd":"hi"}', [])
            .then(() => '', fails);
        expect([why, read(project, '.motd')[0], dev.ran]).toStrictEqual([
            'settings.no-home: motd on dev',
            'project\n',
            [],
        ]);
    });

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
