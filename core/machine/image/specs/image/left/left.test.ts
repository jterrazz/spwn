import { given, named } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { personAsked, shownAs } from '../../../../../kernel/confirmation/known.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { own, reclaimable } from '../../../composition.ts';
import { remove, update } from '../../../contract/images.ts';
import { store } from '../../../internal/infrastructure/own/record.ts';
import { base, Built, clock, older, pinned, plant } from '../__setup__/images.ts';

const context = background();

type Made = readonly { readonly image: string; readonly name: string }[];

// value: the images of the engine over a fake hypervisor whose registry holds both macOS images, with the machines
// made from them and the builds underway given, and what the engine asks of what was fetched.
function engine(made: () => Promise<Made> = async () => await Promise.resolve([])) {
    const technology = new Technology().registry(pinned, 'macos').registry(older, 'macos');
    const shelf: Process = inProcess();
    const built = new Built(() => false);
    const at = {
        builds: built.builds(),
        clock,
        inventory: async () => await made(),
        open: async () => await Promise.resolve(fake(technology)),
        recipes: undefined,
        shelf,
    };
    const calls = own(at);
    const run = async (name: string, on: Context, image: string) => {
        const call = calls.find((one) => one.meta().name === name);
        await call?.invoke(on, JSON.stringify({ image }));
    };
    return {
        built,
        deletes: async (image: string) => {
            const seen = await run(remove.name, personAsked(context), image).then(
                () => '',
                (error: unknown) => from(error).seen,
            );
            const shown = shownAs(context, seen);
            await run(remove.name, given(named(shown, image)), image);
        },
        fetches: async (image: string) => {
            await run(update.name, given(context), image);
        },
        images: reclaimable(at),
        shelf,
        technology,
    };
}

describe('left', () => {
    test('an image deleted takes the image it was fetched from with it, and nothing is left', async () => {
        // Given - macos, fetched
        const { deletes, fetches, images, technology } = engine();
        await fetches('macos');
        const fetched = technology.pulls.sources();

        // When - it is deleted
        await deletes('macos');

        // Then - what was fetched went after its guest
        expect([
            fetched,
            technology.pulls.sources(),
            await images.pulls.list(context),
        ]).toStrictEqual([[pinned], [], []]);
        expect(technology.asked().at(-1)).toBe(`free ${pinned}`);
    });

    test('an image that was there before Spwn stays, and is said left, with nobody it can be told to be of', async () => {
        // Given - an image pulled by hand, then macos fetched from it
        const { deletes, fetches, images, technology } = engine();
        technology.pulls.before(pinned);
        await fetches('macos');

        // When - macos is deleted, and what is left is freed
        await deletes('macos');
        const freed = await images.pulls.free(context, [pinned]);

        // Then - it is named and left
        expect([freed, await images.pulls.list(context)]).toStrictEqual([
            [],
            [{ ours: false, source: pinned, taken: 5000 }],
        ]);
    });

    test.each([
        ['another image names it', 'image'],
        ['a build started from it', 'build'],
        ['a record that cannot be read may name it', 'damaged'],
    ] as const)('what was fetched stays while %s', async (_said, by) => {
        // Given - macos, fetched, and something else that uses, or may use, what it came from
        const { built, deletes, fetches, shelf, technology } = engine();
        await fetches('macos');
        if (by === 'image') {
            plant(shelf, { fetched: '2026-10-01T09:00:00Z', name: 'mine', source: pinned });
        } else if (by === 'build') {
            built.made.set('build-dev', pinned);
        } else {
            shelf.plant(store.name, 'broken', new TextEncoder().encode('{'));
        }

        // When - macos is deleted
        await deletes('macos');

        // Then - its guest went, and what it came from is still there
        expect([await technology.guests(), technology.pulls.sources()]).toStrictEqual([
            [],
            [pinned],
        ]);
    });

    test('what a machine was made from stays, is said left, and goes when it is asked to', async () => {
        // Given - a machine made from macos
        const { deletes, fetches, images, technology } = engine(
            async () => await Promise.resolve([{ image: 'macos', name: 'dev' }]),
        );
        await fetches('macos');

        // When - macos is deleted, then what is left is freed by its name
        await deletes('macos');
        const left = await images.pulls.list(context);
        const other = await images.pulls.free(context, [base]);
        const freed = await images.pulls.free(context, [pinned]);

        // Then - it stayed until it was asked for, and nothing goes that was not named
        expect([left, other, freed, technology.pulls.sources()]).toStrictEqual([
            [{ ours: true, source: pinned, taken: 5000 }],
            [],
            [pinned],
            [],
        ]);
    });

    test('machines that cannot be read keep what was fetched, and the image is deleted all the same', async () => {
        // Given - an inventory of the machines that is refused
        const { deletes, fetches, images, technology } = engine(
            async () => await Promise.reject(new Error('unread')),
        );
        await fetches('macos');

        // When - macos is deleted
        await deletes('macos');

        // Then - its guest went, and what it came from is left
        expect([await technology.guests(), await images.pulls.list(context)]).toStrictEqual([
            [],
            [{ ours: true, source: pinned, taken: 5000 }],
        ]);
    });

    test('an image fetched again from a newer one takes the older one with it', async () => {
        // Given - macos, fetched from an older image than the one this build pins
        const { fetches, shelf, technology } = engine();
        await technology.fetch(context, 'macos', older);
        const guest = await technology.identity(context, 'macos');
        plant(shelf, { fetched: '2026-10-01T09:00:00Z', guest, name: 'macos', source: older });

        // When - it is updated
        await fetches('macos');

        // Then - the newer one alone is kept
        expect(technology.pulls.sources()).toStrictEqual([pinned]);
    });

    test('an image reclaimed at night takes what it was fetched from with it', async () => {
        // Given - macos, fetched, that no machine needs
        const { fetches, images, technology } = engine();
        await fetches('macos');
        const [candidate] = await images.candidates(context);

        // When - it is reclaimed
        await images.free(context, candidate ?? { guest: '', name: '' });

        // Then - nothing it was fetched from is left
        expect(technology.pulls.sources()).toStrictEqual([]);
    });
});
