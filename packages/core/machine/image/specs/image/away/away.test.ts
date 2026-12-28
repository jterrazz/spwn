import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { base, builder, from } from '../../../__tests__/image/images.ts';

const context = background();

// value: the images of a Library of one image, one source of which cannot be read.
function away() {
    const technology = new Technology();
    const [images] = builder(technology, inProcess(), new Map([['@spwn/desk', from(base)]]), {
        library: async (_context, unread) => {
            unread(new Error('library.unreadable: tour: no such folder'));
            return await Promise.resolve(['@spwn/desk']);
        },
    });
    return images;
}

describe('away', () => {
    test('a source that cannot be read leaves the images of the others listed', async () => {
        // Given - the images of this Mac
        const images = away();

        // When - they are listed, and the one of a source that reads is shown
        const { images: listed } = await images.list(context, {});
        const shown = await images.show(context, { image: 'desk' });

        // Then - both hold it
        expect(listed.map(({ name }) => name)).toContain('desk');
        expect(shown.name).toBe('desk');
    });

    test('an image no source that reads holds is refused with the source that does not', async () => {
        // Given - the images of this Mac
        const images = away();

        // When - it is shown, then updated
        const shown = await images.show(context, { image: 'theirs' }).catch(String);
        const updated = await images.update(context, { image: 'theirs' }).catch(String);

        // Then - the source is named by both, since it may hold it
        expect(shown).toContain('tour');
        expect(updated).toContain('tour');
    });
});
