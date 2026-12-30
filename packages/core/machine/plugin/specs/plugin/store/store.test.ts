import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { inWorld, planOf, readers, stored } from '../../../__tests__/plugin/store.ts';
import { files } from '../../../internal/infrastructure/library/library.ts';

// value: the plugins of the store with no method for a system, each refused there as having none; every other plugin
// of the store plans there. A plugin added to the store plans on both systems, or is named here.
const methodless: ReadonlyMap<'linux' | 'macos', readonly string[]> = new Map([
    [
        'linux',
        [
            '@spwn/agent-desktop',
            '@spwn/bitwarden',
            '@spwn/claude-desktop',
            '@spwn/cocoapods',
            '@spwn/compressor',
            '@spwn/dia',
            '@spwn/discord',
            '@spwn/final-cut-pro',
            '@spwn/ghostty',
            '@spwn/google-chrome',
            '@spwn/herdr-app',
            '@spwn/homebrew',
            '@spwn/jump-desktop',
            '@spwn/jump-desktop-connect',
            '@spwn/logic-pro',
            '@spwn/mas',
            '@spwn/notion',
            '@spwn/passepartout',
            '@spwn/pipifier',
            '@spwn/raindrop',
            '@spwn/xcodegen',
            '@spwn/zed',
        ],
    ],
    [
        'macos',
        [
            '@spwn/browser-sandbox',
            '@spwn/bookkeeper-sample',
            '@spwn/browser-libraries',
            '@spwn/browser-shell',
            '@spwn/build-essential',
            '@spwn/chart-python',
            '@spwn/developer-sample',
            '@spwn/docker',
            '@spwn/job-agent-browser',
            '@spwn/job-formats',
            '@spwn/job-ghidra',
            '@spwn/job-node',
            '@spwn/job-rea',
            '@spwn/job-uv',
            '@spwn/job-workspace',
            '@spwn/notebook-sample',
            '@spwn/office-python',
            '@spwn/postgresql-client',
            '@spwn/reverse-engineer-sample',
            '@spwn/video-sample',
        ],
    ],
]);

// value: the code a plan's refusal opens with, or none for a plan that answered.
function codeOf(refused: string): string {
    return refused === '' ? '' : (refused.split(':')[0] ?? '');
}

describe('store', () => {
    afterEach(settled);

    // invariant: every plugin of the store is read whole by the Library, its manifest and each file it takes from the
    // store's folder, so no plugin of it fails a plan that only searches the store.
    test('every plugin of the store is read by the Library, its file and every file it takes from the store', async () => {
        // Given - the Library over the store, as the program hands it the store's files
        const given = readers();
        const library = files(given.plugin, given.plugins, given.file, undefined);

        // When - each plugin of the store is read
        const said: string[] = [];
        for (const name of stored) {
            try {
                const [, found] = await library.plugin(background(), name);
                said.push(found ? '' : `${name}: not found`);
            } catch (error) {
                said.push(error instanceof Error ? error.message : String(error));
            }
        }

        // Then - every one is found and read, none refused
        expect(said.filter((one) => one !== '')).toStrictEqual([]);
        expect(stored.length).toBeGreaterThan(20);
    });

    // invariant: every plugin of the store plans alone on a fresh Ubuntu and on a fresh Mac of the world whose managers
    // hold its packages, and one with no method for the system is refused as having none, never by a read of the store.
    test.each(['linux', 'macos'] as const)(
        'every plugin of the store plans on a machine of %s, or is refused there as having no method',
        async (os) => {
            // Given - a fresh machine of that system in the world, planned through the brick over the store
            const none = methodless.get(os) ?? [];

            // When - each plugin of the store is planned alone on it
            const told: (readonly [string, number, string])[] = [];
            for (const name of stored) {
                const [exit, , refused] = await planOf(inWorld(os), name);
                told.push([name, exit, codeOf(refused)]);
            }

            // Then - each plans, but those with no method there, refused as such
            const refusals = new Map(none.map((name) => [name, 'plugins.no-method'] as const));
            expect(told).toStrictEqual(
                stored.map((name) => {
                    const code = refusals.get(name) ?? '';
                    return [name, code === '' ? 0 : 2, code];
                }),
            );
        },
    );
});
