import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { base, builder, from, images, older, plant } from '../../../__tests__/image/images.ts';

// value: a call its caller ends while the image of that name is fetched, whatever guest it is fetched into.
function endingAt(technology: Technology, image: string) {
    const [context, cancel] = withCancel(background());
    const fetch = technology.fetch.bind(technology);
    technology.fetch = async (...args) => {
        if (args[1].endsWith(image)) {
            cancel();
            throw new Error('the fetch was ended');
        }
        return await fetch(...args);
    };
    return context;
}

describe('ended', () => {
    test.each([
        ['macos', 'macos not updated, macos-xcode not tried'],
        ['macos-xcode', 'macos updated, macos-xcode not updated'],
    ])('a bare update its caller ends at %s says %s', async (image, became) => {
        // Given - macos and macos-xcode held at another digest
        const technology = new Technology();
        const shelf = inProcess();
        const i = images(technology, shelf);
        for (const name of ['macos', 'macos-xcode']) {
            await fake(technology).fetch(background(), name, older);
            const guest = await technology.identity(background(), name);
            plant(shelf, { fetched: '2026-10-01T09:00:00Z', guest, name, source: older });
        }

        // When - every image held is updated, and the call is ended while that one is fetched
        const context = endingAt(technology, image);
        const said = await i
            .update(context, { image: '' })
            .then(() => '')
            .catch(String);

        // Then - it says what became of each, and why it stopped
        expect(said).toContain(`image.host-failed: ${became}: `);
        expect(said).toContain('the fetch was ended');
    });

    test('a bare build its caller ends names the images built, the one that is not and the ones never tried', async () => {
        // Given - three images built, then the file of each changed
        const technology = new Technology();
        const names = ['dev', 'lab', 'web'].map((name) => `machines/${name}.yaml`);
        const files = new Map(names.map((name) => [name, from(base)]));
        const [i] = builder(technology, inProcess(), files);
        await i.build(background(), { machinefile: names.join(' ') });
        for (const name of names) {
            files.get(name)?.set('plugins', '["git","node"]');
        }

        // When - every image is built, and the call is ended while the second is
        const context = endingAt(technology, 'lab');
        const said = await i
            .build(context, { machinefile: '' })
            .then(() => '')
            .catch(String);

        // Then - it says what became of each of the three
        expect(said).toContain('dev built, lab not built, web not tried: ');
    });
});
