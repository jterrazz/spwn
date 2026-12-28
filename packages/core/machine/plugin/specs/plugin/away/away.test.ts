import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Manifest } from '../../../../../plugin/manifest.ts';
import { installing, zed } from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import type { Library } from '../../../internal/application/gateway/gateway.ts';
import { allOf, bringersOf, keysOf } from '../../../internal/application/managed.ts';
import { sourcedNames } from '../../../internal/application/naming.ts';

const context = background();
const gone = new Error('library.unreadable: tour: no such folder');

const brew: Manifest = {
    internal: false,
    manager: { keys: ['brew'] },
    provides: ['brew'],
    summary: 'Homebrew.',
};

const packs = new Map<string, readonly string[]>();

// value: a Library of one plugin that brings `brew`, one source of which cannot be read.
const library: Library = {
    pack: async (_context, name) => await Promise.resolve(packs.get(name)),
    plugin: async () => await Promise.resolve([brew, true, '', '']),
    plugins: async (_context, unread) => {
        if (unread === undefined) {
            throw gone;
        }
        unread(gone);
        return await Promise.resolve(['@spwn/homebrew']);
    },
};

const tool = '@fleet/tool';

// value: a Mac that holds a tool by its cask, whose plugin now offers a formula too, then a source of its Library away.
async function holding() {
    const beside = new Map([[tool, zed]]);
    const shared: { away?: Error; beside: Map<string, string>; store: boolean } = {
        beside,
        store: false,
    };
    const dev = inWorld('bare macos', shared);
    dev.held.add('brew');
    await dev.command(...installing(tool));
    beside.set(tool, zed.replace('cask: zed', 'cask: zed\n        brew: jq'));
    shared.away = gone;
    return dev;
}

describe('away', () => {
    afterEach(settled);

    test('a source that cannot be read leaves the plugins of the others read', async () => {
        // Given - a Library of one plugin, one source of which cannot be read

        // When - its plugins are read whole
        const { read, unread } = await allOf(context, library);

        // Then - the others are held, and the source is set apart with its failure
        expect([[...read.keys()], unread]).toStrictEqual([['@spwn/homebrew'], [gone]]);
    });

    test('the plugin that brings a manager is named, and no manager is said to have none', async () => {
        // Given - the same Library

        // When - two managers are asked for, one of which no plugin read brings
        const bringer = await bringersOf(context, library);

        // Then - the first is named, and the other is left unsaid, as the source away may bring it
        expect([bringer('brew'), bringer('port')]).toStrictEqual(['@spwn/homebrew', undefined]);
    });

    test('a bare name, which any source may hold, is refused; a whole name is not', async () => {
        // Given - the same Library

        // When - each name is read
        const bare = await sourcedNames(context, library, 'git').catch(String);
        const whole = await sourcedNames(context, library, '@spwn/git');

        // Then - `git` waits for the source, and `@spwn/git` does not
        expect([bare, whole]).toStrictEqual([String(gone), ['@spwn/git']]);
    });

    test('a manager a plugin read brings covers its keys and says nothing; another says what was not read', async () => {
        // Given - the same Library

        // When - the keys of two managers are read
        const covered = [
            await keysOf(context, library, 'brew'),
            await keysOf(context, library, 'port'),
        ];

        // Then - the second stands for itself, beside the source that may bring it
        expect(covered).toStrictEqual([
            { keys: ['brew'], unread: [] },
            { keys: ['port'], unread: [gone] },
        ]);
    });

    test.each([
        ['update', ['plugins', 'update', '--on', 'dev', '--manager', 'cask', '--plan'], 'cask'],
        ['move', ['plugins', 'move', '--on', 'dev', tool, '--to', 'brew', '--plan'], 'brew'],
    ])(
        'an %s by a manager named says the source that was not read',
        async (_act, words, manager) => {
            // Given - a tool held while a source is away
            const dev = await holding();

            // When - the act is asked for its plan
            const shown = await dev.command(...words);

            // Then - it is planned, and says the source
            expect(shown.join('\n')).toContain(
                `${manager}: read as that one manager, since what may bring it was not read: ${gone.message}`,
            );
        },
    );

    test('a move to a manager the plugin does not name is refused by the source that may bring it', async () => {
        // Given - a tool held while a source is away
        const dev = await holding();

        // When - it is moved to a manager no plugin read brings
        const [exit, , refused] = await dev.command(
            'plugins',
            'move',
            '--on',
            'dev',
            tool,
            '--to',
            'port',
        );

        // Then - the source is said, not that there is no way
        expect([
            exit === 0,
            refused.includes(gone.message),
            refused.includes('no-way'),
        ]).toStrictEqual([false, true, false]);
    });
});
