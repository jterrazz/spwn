import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Manifest } from '../../../../../plugin/manifest.ts';
import type { Library } from '../../../internal/application/gateway/gateway.ts';
import { allOf, bringersOf } from '../../../internal/application/managed.ts';
import { sourcedNames } from '../../../internal/application/naming.ts';

const context = background();
const gone = new Error('library.unreadable: tour: no such folder');

const brew: Manifest = { internal: false, manager: { keys: ['brew'] }, summary: 'Homebrew.' };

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

describe('away', () => {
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
});
