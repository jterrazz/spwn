import { background } from '../../../../../../kernel/confirmation/context.ts';
import type { Plugins } from '../../../application/gateway/contract.ts';
import { Library } from '../library.ts';

const encoder = new TextEncoder();

// value: a plugin that declares the clock's setting and the values it takes.
const clock = [
    'kind: plugin',
    "summary: 'The clock of the machine.'",
    'settings:',
    '    - name: timezone',
    "      summary: 'The timezone of the clock.'",
    '      values:',
    '          - utc',
    '          - europe/paris',
    '',
].join('\n');

// value: a file that does not fit the plugin API: it says nothing of what it is.
const unfit = 'kind: plugin\n';

// value: the plugins of a Library, each by its name and its file, in the order given; a name with no file is one the
// Library lists and no source holds.
function plugins(...held: readonly (readonly [string, string | undefined])[]): Plugins {
    return {
        plugin: async (_context, name) => {
            const file = held.find(([one]) => one === name)?.[1];
            return await Promise.resolve([encoder.encode(file ?? ''), file !== undefined] as const);
        },
        plugins: async () => await Promise.resolve(held.map(([name]) => name)),
    };
}

// value: what a reading answers, or the error it is refused with, as a text.
async function said(reading: Promise<unknown>): Promise<string> {
    const [read] = await Promise.allSettled([reading]);
    return read.status === 'fulfilled' ? JSON.stringify(read.value) : String(read.reason);
}

describe('library', () => {
    // invariant: the shelf of the composed engine finds a setting in the plugins of the Library, as the plugin brick
    // finds a plugin, and never in a folder of the project.
    test('a setting is found in the plugin of the Library that declares it, with its values', async () => {
        // Given - a Library holding a plugin of the store with the clock's setting, after one listed with no file
        const shelf = new Library(plugins(['@acme/gone', undefined], ['@spwn/system', clock]));

        // When - the clock's setting and one no plugin declares are read
        const found = await shelf.setting('timezone');
        const { 1: unfound } = await shelf.setting('hostname');

        // Then - the setting is found with its values, the other is not
        expect([found, unfound]).toStrictEqual([
            [{ name: 'timezone', values: ['utc', 'europe/paris'] }, true],
            false,
        ]);
    });

    test('a plugin whose file does not fit the plugin API is passed over when another holds the setting', async () => {
        // Given - a Library whose first plugin does not fit the plugin API, and whose second declares the setting
        const shelf = new Library(plugins(['@fleet/broken', unfit], ['@spwn/system', clock]));

        // When - the setting is read
        const found = await said(shelf.setting('timezone'));

        // Then - it is found in the plugin that declares it
        expect(found).toBe('[{"name":"timezone","values":["utc","europe/paris"]},true]');
    });

    // invariant: a setting several plugins declare is held by the plugin the plugin brick would pick to bring a way
    // several plugins bring: the first by name, whatever order the Library lists them in.
    test('a setting two plugins of two sources declare is held by the first of them by name, whatever order the Library lists them in', async () => {
        // Given - a Library listing the store's clock before a source's, which declares the setting with other values
        const fleetClock = clock.replace('europe/paris', 'europe/london');
        const shelf = new Library(plugins(['@spwn/system', clock], ['@fleet/clock', fleetClock]));

        // When - the setting is read
        const found = await shelf.setting('timezone');

        // Then - the source's plugin, first by name, holds it, with its values
        expect(found).toStrictEqual([{ name: 'timezone', values: ['utc', 'europe/london'] }, true]);
    });

    test('a setting no plugin holds is refused when a plugin of the Library does not fit the plugin API', async () => {
        // Given - a Library whose one plugin does not fit the plugin API
        const shelf = new Library(plugins(['@fleet/broken', unfit]));

        // When - a setting is read
        const refused = await said(shelf.setting('timezone'));

        // Then - the reading is refused, naming the plugin that could not be read
        expect(
            refused.startsWith(
                'TypeError: a plugin of the Library does not fit the plugin API: @fleet/broken: ',
            ),
        ).toBe(true);
    });

    test('a source that cannot be read refuses only a setting no other source declares', async () => {
        // Given - the clock of the store, beside a source that cannot be read
        const whole = plugins(['@spwn/system', clock]);
        const shelf = new Library({
            plugin: whole.plugin,
            plugins: async (context, unread) => {
                unread?.(new Error('library.unreadable: tour: no such folder'));
                return await whole.plugins(context, unread);
            },
        });

        // When - the clock's setting and one no plugin read declares are read
        const found = await said(shelf.setting('timezone'));
        const refused = await said(shelf.setting('hostname'));
        const { unread } = await shelf.snapshot(background());

        // Then - the first is found, the second refused with the source named, and a list says which is unread
        expect([found, refused, unread]).toStrictEqual([
            '[{"name":"timezone","values":["utc","europe/paris"]},true]',
            'Error: library.unreadable: tour: no such folder',
            ['library.unreadable: tour: no such folder'],
        ]);
    });
});
