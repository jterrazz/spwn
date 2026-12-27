import { background, withMaintenance } from '../../../../../kernel/confirmation/context.ts';
import { withBegins } from '../../../../../kernel/confirmation/doing.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Orphan } from '../../../../hypervisor/contract/work.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { reclaimable } from '../../../composition.ts';
import {
    base,
    bookOn,
    builder,
    clock,
    code,
    devFile,
    devGuest,
    from,
    pinned,
    plant,
} from '../__setup__/images.ts';

const context = background();
const working: readonly Orphan[] = [
    { act: 'fetch', guest: 'macos', kept: 'one' },
    { act: 'build', guest: devGuest, kept: 'two' },
];

// value: what a hold of the images nobody else has is ended with.
const release = () => undefined;

// value: an engine that opens on the records of a fetch and of a build whose guests were never made, and what it keeps
// of them: `held` says whether another act holds the images, `left` the programs of an earlier engine.
function opening({ held = false, left = [] }: { held?: boolean; left?: readonly Orphan[] } = {}) {
    const technology = new Technology({ identity: 'other', name: 'neighbor' });
    Object.assign(technology, {
        works: {
            end: async () => {
                await Promise.resolve();
            },
            left: async () => await Promise.resolve(left),
        },
    });
    const shelf = inProcess();
    const [, built] = builder(technology, shelf, new Map([[devFile, from(base)]]));
    plant(shelf, { fetched: '', name: 'macos', source: pinned });
    built.made.set(devGuest, base);
    const { settle } = reclaimable({
        builds: built.builds(),
        clock,
        open: async () => await Promise.resolve(fake(technology)),
        recipes: undefined,
        shelf,
    });
    const said: string[] = [];
    const saying = withBegins(context, (acts) => {
        said.push(...acts);
        return () => {
            said.push('ended');
        };
    });
    const again = async (acquire: Parameters<typeof withMaintenance>[1]) =>
        await settle(withMaintenance(saying, acquire), () => undefined);
    return {
        again,
        book: bookOn(shelf),
        built,
        kept: async () => {
            const [, image] = await bookOn(shelf).get(context, 'macos');
            return [image, built.made.has(devGuest)];
        },
        shelf,
        opens: async () => await again(() => (held ? undefined : release)),
        said,
        technology,
    };
}

// invariant: a record is written before its guest is made. One whose guest never was is dropped as an engine opens, and
// is kept as long as anything may still make that guest, or its absence is not known.
describe('unmade', () => {
    test('an engine that opens drops the record of a guest that was never made', async () => {
        // Given - the records of a fetch and of a build, and neither guest
        const { kept, opens } = opening();

        // When - the engine settles what was left
        const done = await opens();

        // Then - both went
        const left = await kept();
        expect([done, left]).toStrictEqual([true, [false, false]]);
    });

    test('an engine that opens says the acts it ends, and none once nothing is left', async () => {
        // Given - the records of a fetch and of a build, and neither guest
        const { opens, said } = opening();

        // When - the engine settles what was left, then looks again
        await opens();
        const first = [...said];
        await opens();

        // Then - the first said the acts and their end, and the second said nothing
        expect([first, said]).toStrictEqual([
            ['images.build', 'images.update', 'ended'],
            ['images.build', 'images.update', 'ended'],
        ]);
    });

    test('a program an earlier engine left at work keeps its record', async () => {
        // Given - the same records, each with a program that still works for it
        const { kept, opens } = opening({ left: working });

        // When - the engine settles what was left
        await opens();

        // Then - both are kept
        const left = await kept();
        expect(left).toStrictEqual([true, true]);
    });

    test('a make this engine runs keeps its record', async () => {
        // Given - the same records, both under way in this engine
        const { built, kept, opens } = opening();
        built.underway.building.add('macos');
        built.underway.building.add(devGuest);

        // When - the engine settles what was left
        await opens();

        // Then - both are kept
        const left = await kept();
        expect(left).toStrictEqual([true, true]);
    });

    test('images another act holds are asked again later', async () => {
        // Given - the same records, while the images are held
        const { kept, opens } = opening({ held: true });

        // When - the engine settles what was left
        const done = await opens();

        // Then - it is not done, and both are kept
        const left = await kept();
        expect([done, left]).toStrictEqual([false, [true, true]]);
    });

    test('an act that wants the image ends the clean-up, which is asked again later', async () => {
        // Given - the same records, and an act that asks for one while the guests are read again
        const { again, kept, technology } = opening();
        const guests = technology.guests.bind(technology);
        const at = { gives: () => false, held: [] as readonly string[] };
        const answers: boolean[] = [];
        technology.guests = async () => {
            if (at.held.length > 0) {
                answers.push(at.gives());
            }
            return await guests();
        };

        // When - the engine settles what was left
        const done = await again((names = [], gives = () => false) => {
            Object.assign(at, { gives, held: names });
            return release;
        });

        // Then - it held those guests alone, let go at once and dropped nothing
        const left = await kept();
        expect([at.held, answers, done, left]).toStrictEqual([
            ['macos', 'next-macos', devGuest],
            [true],
            false,
            [true, true],
        ]);
    });

    test('a make begun as the engine takes those images keeps its record', async () => {
        // Given - the same records, and an image and a build begun between the first reading and the hold
        const { again, book, built, kept, shelf } = opening();
        const begun = () => {
            plant(shelf, { fetched: '', name: 'macos-xcode', source: pinned });
            built.made.set('build-later', base);
            return release;
        };

        // When - the engine settles what was left
        const done = await again(begun);

        // Then - it dropped those it held, and neither of the others
        const [, later] = await book.get(context, 'macos-xcode');
        const left = await kept();
        expect([done, left, later, built.made.has('build-later')]).toStrictEqual([
            true,
            [false, false],
            true,
            true,
        ]);
    });

    test('guests that cannot be read clear nothing', async () => {
        // Given - the same records, and a list that fails
        const { kept, opens, technology } = opening();
        technology.guests = async () => await Promise.reject(new Error('no list'));

        // When - the engine settles what was left
        const failed = await code(opens());

        // Then - it fails, and both are kept
        const left = await kept();
        expect([failed === '', left]).toStrictEqual([false, [true, true]]);
    });
});
