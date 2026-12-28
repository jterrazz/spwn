import { given, named } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { personAsked, shownAs } from '../../../../../kernel/confirmation/known.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { kept } from '../../../../../kernel/record/record.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { Built, clock, pinned, plantAt, xcode } from '../../../__tests__/image/images.ts';
import { own, reclaimable, store } from '../../../composition.ts';
import { remove } from '../../../contract/images.ts';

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

    test('a delete says what goes, the image or what an interrupted build left', () => {
        // Given - an image, a build guest and a copy

        // When - the delete of each is confirmed
        const said = ['macos', 'build-dev', 'next-macos'].map(
            (image) => remove.confirm({ image }).consequence,
        );

        // Then - none says that a guest Spwn did not make goes
        expect(said).toStrictEqual([
            'the image macos, until it is fetched or built again',
            'what has the name build-dev, with its disk: the guest an interrupted build left, or the image of that name',
            'what has the name next-macos, with its disk: the new copy an interrupted update left, or the image of that name',
        ]);
    });

    test('the name typed at a terminal deletes the image it was typed for, not one fetched again since', async () => {
        // Given - the image of the engine, and a person asked its name
        const technology = new Technology().registry(pinned, 'macos');
        const shelf = inProcess();
        const fetch = async (fetched: string): Promise<void> => {
            await technology.fetch(context, 'macos', pinned);
            const guest = await technology.identity(context, 'macos');
            plantAt(shelf, 'macos', { fetched, guest, name: 'macos', source: pinned });
        };
        await fetch('2026-10-01T09:00:00Z');
        const open = async () => await Promise.resolve(fake(technology));
        const builds = new Built(() => false).builds();
        const call = own({ builds, clock, open, recipes: undefined, shelf }).find(
            (one) => one.meta().name === remove.name,
        );
        const told = async (on: Context) => {
            try {
                await call?.invoke(on, '{"image":"macos"}');
                return { code: 'ran', seen: '' };
            } catch (error) {
                const { mode, seen } = from(error);
                return { code: mode.code, seen };
            }
        };
        const asked = await told(personAsked(context));

        // When - it is fetched again, and the name typed comes back, then the name typed for the new one
        await technology.delete(context, 'macos');
        await fetch('2026-10-02T09:00:00Z');
        const word = (seen = '') => named(shownAs(context, seen), 'macos');
        const refused = await told(given(word(asked.seen)));
        const [stands] = await technology.guests();
        const ran = await told(given(word(refused.seen)));

        // Then - the first did nothing and asked again with the mark of the new one, which its own name deletes
        expect(asked.code).toBe('confirmation.name-needed');
        expect([refused.code, refused.seen === asked.seen]).toStrictEqual([
            'confirmation.changed',
            false,
        ]);
        expect([stands?.name, ran.code, await technology.guests()]).toStrictEqual([
            'macos',
            'ran',
            [],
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
        const damaged = await claims(context)
            .then(() => '')
            .catch(String);

        // Then - both names are claimed, and the misplaced one refuses the reading
        expect([[...held], damaged]).toStrictEqual([
            ['macos', 'next-macos'],
            'Error: The image inventory is damaged.',
        ]);
    });
});
