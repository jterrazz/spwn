import { settled } from '@spwn/test/double';

import { withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { entriesOf } from '../../../internal/application/pins.ts';
import { inWorld } from '../__setup__/store.ts';

const context = background();

// value: what the key `plugins` of a file plans on dev: each step's words and its command, or the refusal.
async function planned(
    machine: ReturnType<typeof inWorld>,
    plugins: string,
): Promise<readonly (readonly [string, readonly string[]])[] | string> {
    const found = (machine.part.keys ?? []).find((one) => one.name === 'plugins');
    const filed = withDocuments(context, new Map([['plugins', plugins]]), new Map());
    try {
        const prepared: Prepared | undefined = await found?.prepare?.(filed, machine, plugins, []);
        return (prepared?.steps ?? []).map((step) => [step.does(), step.run()] as const);
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('items', () => {
    afterEach(settled);

    // invariant: an item of `plugins:` named by its manager, `{ mise: node }` (N1), is read as the one package that
    // manager installs, with no plugin file, under the name `mise:node`, pinned to that manager.
    test('an item named by its manager is read as its package, pinned to that manager, under the name manager:package', () => {
        // Given - a list of one name, items of each manager that names one package, and a pin
        const listed = [
            '@spwn/git',
            { cask: 'tailscale-app' },
            { brew: 'jq' },
            { apt: 'tool' },
            { mise: 'node' },
            { name: '@spwn/bun', via: 'mise' },
        ];

        // When - it is read
        const entries = entriesOf(listed);

        // Then - each item is its manager's package, pinned to it
        expect(entries).toStrictEqual([
            { name: '@spwn/git' },
            { name: 'cask:tailscale-app', via: 'cask' },
            { name: 'brew:jq', via: 'brew' },
            { name: 'apt:tool', via: 'apt' },
            { name: 'mise:node', via: 'mise' },
            { name: '@spwn/bun', via: 'mise' },
        ]);
    });

    // invariant: an item names one package as its manager names one, or it refuses the whole list, said by its place.
    test.each([
        [{ cask: 'Bad Name' }, 'plugins[0]: `{ cask: ... }` names one package as cask names one'],
        [{ apt: '' }, 'plugins[0]: `{ apt: ... }` names one package as apt names one'],
        [{ cask: 'a', brew: 'b' }, 'plugins[0]: '],
        [{ pkg: 'x' }, 'plugins[0]: '],
    ])('the item %j is refused by its place', (item, said) => {
        // Given - a list of that one item

        // When - it is read
        let refused = '';
        try {
            entriesOf([item]);
        } catch (error) {
            refused = error instanceof Error ? error.message : String(error);
        }

        // Then - it is refused, said by its place
        expect(refused).toStartWith(said);
    });

    // invariant: a Machinefile that names an item plans its package by the manager it names, as a plugin of one app
    // would, with no source of the Library asked for it.
    test('a Machinefile item { apt: tool } plans the package by apt, with no plugin file in any source', async () => {
        // Given - an Ubuntu of the world whose Library holds no plugin `tool`
        const dev = inWorld('linux', { beside: new Map(), store: false });

        // When - a file whose plugins hold the item is planned
        const steps = await planned(dev, '[{"apt":"tool"}]');

        // Then - the package is installed by apt, for the item
        expect(typeof steps === 'string' ? steps : steps.at(-1)?.[0]).toBe(
            'install tool (1.0) with apt for apt:tool',
        );
    });
});
