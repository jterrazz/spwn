import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { imageFiles } from '../../../../machinefile/contract/machinefile.ts';
import { said } from '../../../__tests__/image/build/cancelling.ts';
import {
    base,
    builder,
    devFile,
    devGuest,
    from,
    older,
    pinned,
    plantAt,
} from '../../../__tests__/image/images.ts';
import { fetchedAt } from '../../../__tests__/image/replaced.ts';

const context = background();
const typed = `spwn-next images build ${devFile}`;
const carried = imageFiles('/Users/dev/my project', devFile);
const twin = imageFiles('/Users/dev/other', devFile);

// value: the images of a person who builds from the files of his projects.
function projects() {
    const technology = new Technology({ identity: 'other', name: 'neighbor' });
    technology.registry(pinned, 'macos').registry(older, 'macos');
    const shelf = inProcess();
    const files = new Map([
        [carried, from(base)],
        [twin, from(base)],
    ]);
    const [images, built] = builder(technology, shelf, files);
    return { built, images, shelf, technology };
}

// invariant: the project a caller stands in travels beside the file he typed, and is never a word of a command said.
describe('typed', () => {
    test.each([
        ['a next copy that failed', 'next-dev', ''],
        ['a next copy that is whole', 'next-dev', fetchedAt],
        ['a first build that was cut', 'dev', ''],
    ])('%s is repaired by the file as it is typed', async (_, guest, fetched) => {
        // Given - the guest left, its record naming a file of a project
        const { images, shelf, technology } = projects();
        await technology.fetch(context, guest, pinned);
        const identity = await technology.identity(context, guest);
        const record = { guest: identity, machinefile: carried, name: 'dev', source: pinned };
        plantAt(shelf, guest, { ...record, fetched });

        // When - the images are listed
        const { images: rows } = await images.list(context, {});
        const repairs = rows.flatMap((one) => one.repair ?? []).join('\n');

        // Then - the command is the one a person types
        expect([repairs.includes(`\`${typed}\``), repairs.includes('project:')]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('a failed build names the file as it is typed', async () => {
        // Given - a recipe that fails
        const { built, images } = projects();
        built.fail = new Error('no such package');

        // When - it is built
        const [, words] = await said(images.build(context, { machinefile: carried }));

        // Then - its step names the file, and the project is not said
        expect([
            words.includes(`the image phase of ${devFile}`),
            words.includes('project:'),
        ]).toStrictEqual([true, false]);
        expect(built.baked).toStrictEqual([`bake ${devGuest} ${carried}`]);
    });

    test('two files of one image, and a file that is not there, are named as they are typed', async () => {
        // Given - the same file in two projects, and one in neither
        const { images } = projects();
        const absent = imageFiles('/Users/dev/other', 'machines/none.yaml');

        // When - each is asked for
        const twice = await said(images.build(context, { machinefile: `${carried} ${twin}` }));
        const none = await said(images.build(context, { machinefile: absent }));

        // Then - no sentence says a project
        expect(twice).toStrictEqual([
            'image.no-recipe',
            expect.stringContaining(`${devFile}: ${devFile} names the image dev too`),
        ]);
        expect(none[1].startsWith('project:')).toBe(false);
        expect(none[1]).toContain('machines/none.yaml');
    });
});
