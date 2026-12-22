import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { kept } from '../../../../../kernel/record/record.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { pinned as fetchedNames, own, reclaimable, store } from '../../../composition.ts';
import { fixedNames, remove } from '../../../contract/images.ts';
import { Built, clock, pinned, plantAt, xcode } from '../__setup__/images.ts';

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

    test('a delete says a guest made by hand goes too, under each name this build fetches and no other', () => {
        // Given - the names this build fetches, and one it builds

        // When - the delete of each is confirmed
        const said = [...fetchedNames, 'dev', 'build-dev'].map(
            (image) => remove.confirm({ image }).consequence,
        );

        // Then - the contract's own list of names is the build's, and a built image takes no guest of another
        expect([fixedNames, said]).toStrictEqual([
            fetchedNames,
            [
                'the image macos, until it is fetched or built again. A guest named macos that Spwn did not make goes too, with its disk',
                'the image macos-xcode, until it is fetched or built again. A guest named macos-xcode that Spwn did not make goes too, with its disk',
                'the image dev, until it is fetched or built again',
                'what has the name build-dev, with its disk: the guest an interrupted build left, or the image of that name',
            ],
        ]);
    });

    test('the names images claim hold the new copy of one, and a record under any other name is damage', async () => {
        // Given - an image, and its new copy being made
        const shelf = inProcess();
        plantAt(shelf, 'macos', { fetched: '2026-10-01T09:00:00Z', name: 'macos', source: pinned });
        plantAt(shelf, 'next-macos', { fetched: '', name: 'macos', source: pinned });
        const { claims } = reclaimable({
            builds: {},
            clock,
            open: async () => await Promise.resolve(fake(new Technology())),
            recipes: undefined,
            shelf,
        });

        // When - the claims are read, then read again with a record misplaced
        const held = await claims(context);
        plantAt(shelf, 'else', { fetched: '', name: 'macos', source: pinned });
        const damaged = await claims(context).then(() => '', String);

        // Then - both names are claimed, and the misplaced one refuses the reading
        expect([[...held], damaged]).toStrictEqual([
            ['macos', 'next-macos'],
            'Error: The image inventory is damaged.',
        ]);
    });
});
