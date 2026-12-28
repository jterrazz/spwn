import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { Built, clock, pinned } from '../../../__tests__/image/images.ts';
import { own } from '../../../composition.ts';

type Inventory = Parameters<typeof own>[0]['inventory'];

// value: the machines `images.list` says each image has, and `images.show` those of macos, as the inventory answers.
async function machinesOf(inventory?: Inventory): Promise<readonly unknown[]> {
    const calls = own({
        builds: new Built(() => false).builds(),
        clock,
        ...(inventory === undefined ? {} : { inventory }),
        open: async () => await Promise.resolve(fake(new Technology().registry(pinned, 'macos'))),
        recipes: undefined,
        shelf: inProcess(),
    });
    const asked = async (name: string, input: string): Promise<string> =>
        JSON.stringify(
            await calls.find((one) => one.meta().name === name)?.invoke(background(), input),
        );
    const listed = await asked('images.list', '{}');
    const each = [...listed.matchAll(/"state":"absent"(?<machines>,"machines":\[[^\]]*\])?/gu)];
    const shown = await asked('images.show', '{"image":"macos"}');
    return [each.map((one) => one.groups?.machines), /"machines":\[[^\]]*\]/u.exec(shown)?.[0]];
}

const three: Inventory = async () =>
    await Promise.resolve([
        { image: 'macos', name: 'photos' },
        { image: 'ubuntu', name: 'web' },
        { image: 'macos', name: 'builder' },
    ]);

const damaged: Inventory = async () => await Promise.reject(new Error('damaged'));

describe('machines', () => {
    test('each image names the machines made from it in their order, and none when no machine was', async () => {
        // Given - three machines, two of them made from macos
        // When - the images are listed, and one is shown
        const said = await machinesOf(three);

        // Then - the two of macos, and an empty list for the other
        expect(said).toStrictEqual([
            [',"machines":["builder","photos"]', ',"machines":[]'],
            '"machines":["builder","photos"]',
        ]);
    });

    test('machines whose records could not be read are left out of the answer, never said none', async () => {
        // Given - an inventory that is damaged, then no inventory at all
        // When - the images are listed and shown with each
        const said = [await machinesOf(damaged), await machinesOf()];

        // Then - the images are still answered, with nothing said of their machines
        const unsaid = [[undefined, undefined], undefined];
        expect(said).toStrictEqual([unsaid, unsaid]);
    });
});
