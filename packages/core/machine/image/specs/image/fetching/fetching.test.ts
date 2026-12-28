import { background } from '../../../../../kernel/confirmation/context.ts';
import { withBegins } from '../../../../../kernel/confirmation/doing.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { bookOn, clock, code, pinned } from '../../../__tests__/image/images.ts';
import { absent, fetching, here } from '../../../contract/images.ts';
import type { Store } from '../../../internal/application/gateway/store.ts';
import { Images } from '../../../internal/application/images.ts';
import { fetched as known } from '../../../internal/domain/image.ts';
import { Images as Own } from '../../../internal/infrastructure/own/store.ts';

const context = background();

// value: what a test holds of a fetch: the store it runs in, the promise that it began, and its release.
type Gated = { readonly began: Promise<void>; readonly go: () => void; readonly store: Store };

// value: a store whose fetches wait until they are let go, each one ended then as the store it wraps ends it.
function held(own: Own): Gated {
    const gate = Promise.withResolvers<undefined>();
    const begun = Promise.withResolvers<undefined>();
    return {
        began: begun.promise,
        go: () => {
            gate.resolve(undefined);
        },
        store: {
            adopt: async (asked, name) => {
                await own.adopt(asked, name);
            },
            build: async (asked, recipe, beside) => {
                await own.build(asked, recipe, beside);
            },
            built: async (asked) => await own.built(asked),
            delete: async (asked, name) => await own.delete(asked, name),
            fetch: async (asked, image, beside) => {
                begun.resolve(undefined);
                await gate.promise;
                await own.fetch(asked, image, beside);
            },
            copying: async (name, act) => await own.copying(name, act),
            foretold: async (asked, wanted) => await own.foretold(asked, wanted),
            held: async (asked, name) => await own.held(asked, name),
            judged: async (asked, name) => await own.judged(asked, name),
            left: async (asked) => await own.left(asked),
            recorded: async (asked, name) => await own.recorded(asked, name),
            remains: async (asked, name) => await own.remains(asked, name),
            replaces: async (asked, name, disk) => await own.replaces(asked, name, disk),
            settle: async (asked, name) => await own.settle(asked, name),
            standing: async (asked, name) => await own.standing(asked, name),
            swap: async (asked, name) => {
                await own.swap(asked, name);
            },
        },
    };
}

// value: the images of this build over a fake hypervisor whose registry holds the pinned macOS image, each fetch held
// until it is let go, or failing when the registry holds nothing.
function fetchingImages(holds: boolean): Omit<Gated, 'store'> & { readonly images: Images } {
    const technology = new Technology();
    if (holds) {
        technology.registry(pinned, 'macos');
    }
    const opened = fake(technology);
    const own = new Own({
        book: bookOn(inProcess()),
        builds: {},
        clock,
        open: async () => await Promise.resolve(opened),
    });
    const { began, go, store } = held(own);
    return { began, go, images: new Images({ known, store }) };
}

async function stateOf(images: Images): Promise<readonly string[]> {
    const listed = await images.list(context, {});
    const shown = await images.show(context, { image: 'macos' });
    return [...listed.images.map((one) => one.state), shown.state];
}

describe('fetching', () => {
    // invariant: an image this engine is fetching is said `fetching` by images list and show for as long as its fetch
    // runs, and nothing else: absent before, here once it is held.
    test('an image is listed as fetching while this engine fetches it, and here once its fetch ended', async () => {
        // Given - the images of this build, none held, each fetch held until let go
        const { began, go, images } = fetchingImages(true);

        // When - macos is read, its fetch begun, read again, let go, and read once it ended
        const before = await stateOf(images);
        const updated = images.update(context, { image: 'macos' });
        await began;
        const during = await stateOf(images);
        go();
        await updated;
        const after = await stateOf(images);

        // Then - absent, fetching while its fetch runs, here after, and macos-xcode, never fetched, absent throughout
        expect([before, during, after]).toStrictEqual([
            [absent, absent, absent],
            [fetching, absent, fetching],
            [here, absent, here],
        ]);
    });

    test('an image whose fetch failed is absent again, never left fetching', async () => {
        // Given - an image no registry holds, its fetch held until let go
        const { began, go, images } = fetchingImages(false);

        // When - its fetch is begun, read, let go, and read once it failed
        const updated = code(images.update(context, { image: 'macos' }));
        await began;
        const during = await stateOf(images);
        go();
        const failed = await updated;
        const after = await stateOf(images);

        // Then - fetching while it ran, a failure, and absent after
        expect([during, failed === '', after]).toStrictEqual([
            [fetching, absent, fetching],
            false,
            [absent, absent, absent],
        ]);
    });

    test('a fetch says it changed the images as soon as it is on its way, and a watch that reads then finds it', async () => {
        // Given - the images of this build, and who reads them each time it is told that an act ended
        const { began, go, images } = fetchingImages(true);
        const told: Promise<readonly string[]>[] = [];
        const read = async (acts: readonly string[]) => [...acts, ...(await stateOf(images))];
        const heard = withBegins(context, (acts) => () => {
            told.push(read(acts));
        });

        // When - the fetch of macos is on its way, held, then let go
        const updated = images.update(heard, { image: 'macos' });
        await began;
        const during = await Promise.all(told);
        go();
        await updated;

        // Then - it was told once while the fetch ran, and the images read then said it
        expect(during).toStrictEqual([['images.update', fetching, absent, fetching]]);
    });
});
