import { callingAs } from '../../../../../../kernel/call/caller.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import { Book } from '../../../../../../kernel/record/record.ts';
import { noImage } from '../../../../contract/modes.ts';
import { imaged } from '../imaged.ts';
import { document, store } from '../record.ts';

const asking = callingAs(background(), { creation: 'dev@20261130T000000Z', id: 'dev' });

// value: a Mac whose records hold one machine of that id, and where every name is an image Spwn fetched.
function holding(id: string) {
    const shelf = inProcess();
    shelf.plant(store.name, id, new TextEncoder().encode('{}'));
    return {
        book: new Book(store, document, shelf),
        knows: async () => await Promise.resolve(true),
    };
}

describe('imaged', () => {
    test.each([
        ['the very name of a machine', 'lab', 'lab'],
        ['a name whose machine is recorded in another case', 'Lab', 'lab'],
    ])('a machine makes none from a fetched image that has %s', async (_what, id, image) => {
        // Given - an image Spwn fetched, and a machine a record holds
        const host = holding(id);

        // When - a machine names that image, then its owner
        const asked = imaged(asking, host, image);

        // Then - the machine is refused, and the owner may
        await expect(asked).rejects.toThrow(noImage.of(image).message);
        await expect(imaged(background(), host, image)).resolves.toBeUndefined();
    });

    test('a machine makes one from a fetched image no machine has the name of', async () => {
        // Given - a machine of another name
        const host = holding('lab');

        // Then - the image is given
        await expect(imaged(asking, host, 'base', true)).resolves.toBeUndefined();
    });
});
