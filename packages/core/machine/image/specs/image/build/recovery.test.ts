import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import {
    base,
    bookOn,
    builder,
    code,
    devFile,
    devGuest,
    from,
    older,
    pinned,
    plant,
    plantAt,
} from '../../../__tests__/image/images.ts';
import { answering } from '../../../__tests__/image/replaced.ts';
import { buildLeft, nameHeld, noImage, occupied, running } from '../../../contract/modes.ts';

const context = background();
const fetched = '2026-10-01T09:00:00Z';
const names = ['macos', 'dev'] as const;

function ground(...guests: readonly Partial<Guest>[]) {
    const technology = new Technology(...guests).registry(pinned, 'macos').registry(older, 'macos');
    const shelf = inProcess();
    const [images, built] = builder(technology, shelf, new Map([[devFile, from(base)]]));
    return {
        ask: async (name: string) =>
            await (name === 'macos'
                ? images.update(context, { image: name })
                : images.build(context, { machinefile: devFile })),
        built,
        images,
        shelf,
        technology,
    };
}

async function listedIn(technology: Technology) {
    const guests = await technology.guests();
    return guests.map((guest) => guest.name);
}

describe('recovery', () => {
    test.each(
        names.flatMap((name) => [
            { name, left: 'a fetch that never ended', at: '' },
            { name, left: 'a guest removed with Tart', at: fetched },
        ]),
    )('$name is made again by the same request after $left', async ({ name, at }) => {
        // Given - a record whose guest the hypervisor says is not there
        const { ask, shelf, technology } = ground({ disk: 12, name: 'neighbor' });
        plant(shelf, { fetched: at, name, source: older });

        // When - the owner asks for the image again
        const done = await code(ask(name));

        // Then - the stale record locked nothing and the neighbor is as it was
        const [kept] = await bookOn(shelf).get(context, name);
        expect([done, kept?.fetched, await listedIn(technology)]).toStrictEqual([
            '',
            '2026-11-30T09:00:00Z',
            [name, 'neighbor'].toSorted(),
        ]);
    });

    test('a list of guests that cannot be read never clears a record', async () => {
        // Given - a record, and a hypervisor that answers no list
        const { ask, shelf, technology } = ground();
        plant(shelf, { fetched, name: 'macos', source: older });
        const before = await shelf.all(context);
        technology.guests = async () => await Promise.reject(new Error('no list'));

        // When - the image is asked for again
        const refused = await code(ask('macos'));

        // Then - it is refused and the record is as it was
        expect([refused, await shelf.all(context), technology.asked()]).toStrictEqual([
            'image.host-failed',
            before,
            [],
        ]);
    });

    test.each(names)(
        'the refusal of an unfinished %s names a delete that frees it',
        async (name) => {
            // Given - a guest under the name, and the record of a fetch that never ended
            const { ask, images, shelf, technology } = ground();
            await fake(technology).fetch(context, name, older);
            plant(shelf, { fetched: '', name, source: older });

            // When - it is asked for, deleted as the refusal says, then asked for again
            const refused = await ask(name)
                .then(() => undefined)
                .catch(held);
            const deleted = await answering(
                name,
                async (asked) => await images.delete(asked, { image: name }),
            );
            const again = await code(ask(name));

            // Then - the way out the refusal gives works
            expect([
                refused?.mode.code,
                refused?.repair.includes(`spwn-next images delete ${name} --confirm ${name}`),
                deleted,
                again,
            ]).toStrictEqual([occupied.code, true, { download: { size: 5000 }, name }, '']);
        },
    );

    test.each([
        { name: 'macos', left: 'a record without a guest', at: fetched, guest: false },
        { name: 'dev', left: 'a record without a guest', at: fetched, guest: false },
        { name: 'macos', left: 'an unfinished record and its guest', at: '', guest: true },
        { name: 'dev', left: 'an unfinished record and its guest', at: '', guest: true },
    ])('images delete frees $name from $left', async ({ name, at, guest }) => {
        // Given - what a crash or a delete made with Tart left under the name
        const { ask, images, shelf, technology } = ground();
        plant(shelf, { fetched: at, name, source: older });
        if (guest) {
            await fake(technology).fetch(context, name, older);
        }

        // When - it is deleted, then asked for again
        const deleted = await answering(
            name,
            async (asked) => await images.delete(asked, { image: name }),
        );
        const left = [await shelf.all(context), await technology.guests()];
        const again = await code(ask(name));

        // Then - nothing is left under the name and the name serves again
        const said = guest ? { download: { size: 5000 }, name } : { name };
        expect([deleted, left, again]).toStrictEqual([said, [[], []], '']);
    });

    test.each(['MACOS', 'macos'])(
        'a guest %s no record holds is never deleted for the fixed name macos',
        async (guest) => {
            // Given - a guest made by hand under a name only Spwn's own image can have
            const { ask, images, technology } = ground({ disk: 80, name: guest });

            // When - the image is asked for, deleted as the refusal says, then asked for again
            const refused = await code(ask('macos'));
            const kept = await listedIn(technology);
            const deleted = await code(
                answering('macos', async (asked) => await images.delete(asked, { image: 'macos' })),
            );
            const stands = await listedIn(technology);
            await technology.delete(context, guest);
            const again = await code(ask('macos'));

            // Then - it stands whatever is typed, and the name serves again once its owner removed it
            expect([refused, kept, deleted, stands, again]).toStrictEqual([
                occupied.code,
                [guest],
                occupied.code,
                [guest],
                '',
            ]);
        },
    );

    test('a damaged or misnamed record never locks a fixed name', async () => {
        // Given - macos under the record of another image, and one no program can read
        const misnamed = ground();
        plantAt(misnamed.shelf, 'macos', { fetched, name: 'dev', source: pinned });
        const damaged = ground();
        damaged.shelf.plant('machine.images', 'macos', new TextEncoder().encode('{'));

        // When - each is deleted, then macos asked for
        const deleted = [
            await misnamed.images.delete(context, { image: 'macos' }),
            await damaged.images.delete(context, { image: 'macos' }),
        ];
        const again = [await code(misnamed.ask('macos')), await code(damaged.ask('macos'))];

        // Then - both serve again
        expect([deleted, again]).toStrictEqual([
            [{ name: 'macos' }, { name: 'macos' }],
            ['', ''],
        ]);
    });

    test('a guest Spwn did not make is never deleted for a build', async () => {
        // Given - a guest made by hand under the name a Machinefile gives its image
        const { ask, images, technology } = ground({ disk: 80, name: 'dev' });

        // When - the image is built, then deleted
        const built = await code(ask('dev'));
        const deleted = await code(images.delete(context, { image: 'dev' }));

        // Then - the refusal names another filename and the guest is left whole
        expect([
            built,
            nameHeld.repair.includes('filename'),
            deleted,
            technology.asked(),
        ]).toStrictEqual([nameHeld.code, true, noImage.code, []]);
    });

    test('a machine is never deleted as an image', async () => {
        // Given - a machine of Spwn's named macos before the image was ever fetched
        const { ask, built, images, technology } = ground({ disk: 80, name: 'macos' });
        built.machines.add('macos');

        // When - the image is asked for, then deleted
        const refused = await code(ask('macos'));
        const deleted = await code(images.delete(context, { image: 'macos' }));

        // Then - the machine is left whole and the refusal names it
        expect([
            refused,
            nameHeld.repair.includes('spwn-next machines delete'),
            deleted,
            technology.asked(),
        ]).toStrictEqual([nameHeld.code, true, noImage.code, []]);
    });

    test.each([true, false])(
        'a build guest nothing proves, running %p, is freed by its own delete',
        async (runs) => {
            // Given - the guest and the machine record a crash left in the middle of a build
            const { ask, built, images, technology } = ground({
                disk: 12,
                name: devGuest,
                running: runs,
            });
            built.made.set(devGuest, base);

            // When - it is built, deleted as the refusal says, then built again
            const refused = await code(ask('dev'));
            const deleted = await answering(
                devGuest,
                async (asked) => await images.delete(asked, { image: devGuest }),
            );
            const left = [await listedIn(technology), [...built.made.keys()]];
            const again = await code(ask('dev'));

            // Then - the leftover is gone with its record
            expect([refused, deleted, left, again]).toStrictEqual([
                buildLeft.code,
                { name: devGuest },
                [[], []],
                '',
            ]);
        },
    );

    test('an image that runs is stopped by its owner, never by a delete', async () => {
        // Given - macos running, with the record of its fetch
        const { images, shelf, technology } = ground({ disk: 80, name: 'macos', running: true });
        plant(shelf, { fetched, name: 'macos', source: older });

        // When - it is deleted
        const deleted = await code(images.delete(context, { image: 'macos' }));

        // Then - it is refused and the guest still runs
        expect([deleted, technology.where('macos')]).toStrictEqual([running.code, 'behind']);
    });

    test('a bare build builds every other image before it names the one it could not', async () => {
        // Given - dev held as another recipe built it and running, and extra whose guest was removed with Tart
        const technology = new Technology();
        const shelf = inProcess();
        const extra = 'machines/extra.yaml';
        const files = new Map([
            [devFile, from(base)],
            [extra, from(base)],
        ]);
        const [images] = builder(technology, shelf, files);
        await images.build(context, { machinefile: devFile });
        for (const [name, machinefile] of [
            ['dev', devFile],
            ['extra', extra],
        ] as const) {
            const recipe = `sha256:${'b'.repeat(64)}`;
            plant(shelf, { fetched, machinefile, name, recipe, source: base, system: 'linux' });
        }
        await technology.boot(context, 'dev', []);

        // When - every image built here is built again
        const refused = await code(images.build(context, { machinefile: '' }));

        // Then - extra was built although dev, before it, was refused
        expect([refused, await listedIn(technology)]).toStrictEqual([
            running.code,
            ['dev', 'extra'],
        ]);
    });
});
