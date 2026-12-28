import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Guest, Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { Built, clock, images, pinned } from '../../../__tests__/image/images.ts';
import { own } from '../../../composition.ts';
import type { Image } from '../../../contract/documents.ts';
import { sizedBy } from '../../../internal/application/sized.ts';

const context = background();
const volume = '/dev/disk3s5';
const said = /"size":(?<size>\d+)(?:,"volume":"(?<volume>[^"]*)")?/u;

// value: the size and the volume `images.list` and `images.show` say of macos, which this Mac holds or not, by a
// hypervisor whose guests and space are the ones given.
async function saidOf(
    guest: Guest,
    space: Hypervisor['space'],
    held = true,
    takes?: Hypervisor['takes'],
): Promise<readonly unknown[]> {
    const technology = new Technology().registry(pinned, 'macos');
    const shelf = inProcess();
    if (held) {
        await images(technology, shelf).update(context, { image: 'macos' });
    }
    const opened = Object.assign(fake(technology), {
        guests: async () => await Promise.resolve([guest]),
        space,
        takes,
    });
    const calls = own({
        builds: new Built(() => false).builds(),
        clock,
        open: async () => await Promise.resolve(opened),
        recipes: undefined,
        shelf,
    });
    const asked = async (name: string, input: string): Promise<unknown> => {
        const answered = await calls
            .find((one) => one.meta().name === name)
            ?.invoke(context, input);
        // invariant: the download of an image has a size of its own, which is not the one read here.
        const whole = JSON.stringify(answered).replace(/"download":\{[^}]*\},?/u, '');
        const found = said.exec(whole)?.groups;
        return found === undefined ? undefined : [found.size, found.volume];
    };
    return [await asked('images.list', '{}'), await asked('images.show', '{"image":"macos"}')];
}

const uncounted: Guest = { disk: 50, name: 'macos', running: false };
const counted: Guest = { ...uncounted, taken: 28_610 };
const onDisk = async () => await Promise.resolve({ device: volume, free: 1 });
const measured = async () =>
    await Promise.resolve({
        sizes: new Map([
            ['macos', 28_610],
            ['xcode', 9],
        ]),
    });
const refused = async () => await Promise.reject(new Error('refused'));

describe('sized', () => {
    // invariant: `tart` cuts 5.3 GB to 5: the size said is never below what the disk of the image takes.
    test.each([
        { says: 5054, takes: 5054 },
        { says: 4768, takes: 12 },
        { says: 4768, takes: undefined },
    ])(
        'an image counted at 5 GB, its disk taking $takes MB, says $says',
        async ({ says, takes }) => {
            // Given - macos, that its hypervisor counts at 5 whole gigabytes, and what its disk takes
            const read = async () => await Promise.resolve(takes);

            // When - the images are listed, and it is shown
            const answered = await saidOf({ ...uncounted, taken: 4768 }, onDisk, true, read);

            // Then - both say the larger of the two
            expect(answered).toStrictEqual([
                [String(says), volume],
                [String(says), volume],
            ]);
        },
    );

    test('an image says what its hypervisor counts of it, and the volume it is on', async () => {
        // Given - macos, held, which takes 28,610 MB of the disk of this Mac
        // When - the images are listed, and it is shown
        const answered = await saidOf(counted, onDisk);

        // Then - both say it
        expect(answered).toStrictEqual([
            ['28610', volume],
            ['28610', volume],
        ]);
    });

    test('what was not measured is left out, never zero', async () => {
        // Given - a hypervisor that counts nothing, then one that cannot say on which volume it is
        const answered = [await saidOf(uncounted, onDisk), await saidOf(counted, refused)];

        // Then - no size at all, then a size with no volume
        expect(answered).toStrictEqual([
            [undefined, undefined],
            [
                ['28610', undefined],
                ['28610', undefined],
            ],
        ]);
    });

    test('an image that is not here is never sized, and a measure that fails leaves the images as they are', async () => {
        // Given - a Mac that holds no image, though a guest has its name; and images that no one can measure
        const listed: readonly Image[] = [
            { name: 'macos', source: 'macos', state: 'here', system: 'macos' },
        ];

        const gone: Image = { name: 'xcode', source: 'xcode', state: 'absent', system: 'macos' };

        // When - they are asked, and one that is absent is listed beside one that is here
        const absent = await saidOf(counted, onDisk, false);
        const left = await sizedBy(refused)(context, listed);
        const beside = await sizedBy(measured)(context, [...listed, gone]);

        // Then - nothing is said of its size, and the list is still answered
        expect(absent).toStrictEqual([undefined, undefined]);
        expect(left).toStrictEqual(listed);
        expect(beside.map((one) => one.size)).toStrictEqual([28_610, undefined]);
    });
});
