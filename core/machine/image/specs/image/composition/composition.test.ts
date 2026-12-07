import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { kept } from '../../../../../kernel/record/record.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { own, store } from '../../../composition.ts';
import { Built, clock, pinned, xcode } from '../__setup__/images.ts';

const context = background();

describe('composition', () => {
    test('the images of the engine are composed as five calls over the store machine.images, which a reset keeps', async () => {
        // Given - the images composed over a fake hypervisor whose registry holds the pinned macOS image
        const technology = new Technology().registry(pinned, 'macos');
        const opened = fake(technology);
        const calls = own({
            builds: new Built(() => false).builds(),
            clock,
            open: async () => await Promise.resolve(opened),
            recipes: undefined,
            shelf: inProcess(),
        });

        // When - the calls are named, and the list asked
        const names = calls.map((one) => one.meta().name);
        const listed = await calls
            .find((one) => one.meta().name === 'images.list')
            ?.invoke(context, '{}');

        // Then - the five calls answer, the list names macos and macos-xcode absent, its fields in the order Go writes them, and the store is kept
        expect([names, JSON.stringify(listed), store.name, store.keeping]).toStrictEqual([
            ['images.list', 'images.show', 'images.update', 'images.build', 'images.delete'],
            `{"images":[{"name":"macos","system":"macos","source":"${pinned}","state":"absent"},{"name":"macos-xcode","system":"macos","source":"${xcode}","state":"absent"}]}`,
            'machine.images',
            kept,
        ]);
    });
});
