import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { locks } from '../../../composition.ts';
import {
    absent,
    build,
    here,
    list,
    older as olderState,
    remove,
    show,
    update,
} from '../../../contract/images.ts';
import { hostFailed, noImage, occupied, running } from '../../../contract/modes.ts';
import { Images } from '../../../internal/application/images.ts';
import { Images as Own } from '../../../internal/infrastructure/own/store.ts';
import {
    base,
    bookOn,
    builder,
    clock,
    code,
    devFile,
    from,
    images,
    older,
    pinned,
    plant,
    plantAt,
    xcode,
} from '../__setup__/images.ts';

const context = background();

// value: the state `images show macos` answers.
async function state(i: Images): Promise<string> {
    const shown = await i.show(context, { image: 'macos' });
    return shown.state;
}

describe('images', () => {
    test('testAnImageIsFetchedByItsPinnedDigestOnceAndListedHere', async () => {
        // Given - the images of this build, none held
        const technology = new Technology();
        const i = images(technology, inProcess());

        // When - they are listed, macos is fetched, shown, and every image held is updated again
        const listed = await i.list(context, {});
        const updated = await i.update(context, { image: 'macos' });
        const shown = await i.show(context, { image: 'macos' });
        const again = await i.update(context, { image: '' });

        // Then - macos was absent, was fetched once by its pinned digest, and is here and current after
        expect([listed, updated, shown, again, technology.asked()]).toStrictEqual([
            {
                images: [
                    { name: 'macos', source: pinned, state: absent, system: 'macos' },
                    { name: 'macos-xcode', source: xcode, state: absent, system: 'macos' },
                ],
            },
            { current: [], fetched: ['macos'] },
            {
                fetched: '2026-11-30T09:00:00Z',
                name: 'macos',
                source: pinned,
                state: here,
                system: 'macos',
            },
            { current: ['macos'], fetched: [] },
            [`fetch macos ${pinned}`],
        ]);
    });

    test('a bare update replaces an older image by a copy made beside it', async () => {
        // Given - macos held at another digest, with the record of its fetch
        const technology = new Technology();
        const shelf = inProcess();
        const i = images(technology, shelf);
        await fake(technology).fetch(context, 'macos', older);
        const guest = await technology.identity(context, 'macos');
        plant(shelf, { fetched: '2026-10-01T09:00:00Z', guest, name: 'macos', source: older });

        // When - its state is read, every image held is updated, and its state read again
        const before = await state(i);
        const done = await i.update(context, { image: '' });
        const after = await state(i);

        // Then - the old image goes only once the new one is there
        expect([before, done, after, technology.asked()]).toStrictEqual([
            olderState,
            { current: [], fetched: ['macos'] },
            here,
            [
                `fetch macos ${older}`,
                `fetch next-macos ${pinned}`,
                'delete macos',
                'rename next-macos macos',
            ],
        ]);
    });

    test('a bare update says every image it could not make, each with why, beside the ones it made', async () => {
        // Given - macos and macos-xcode held at another digest, and a registry that has the new macos alone
        const technology = new Technology();
        const shelf = inProcess();
        const i = images(technology, shelf);
        for (const name of ['macos', 'macos-xcode']) {
            await fake(technology).fetch(context, name, older);
            const guest = await technology.identity(context, name);
            plant(shelf, { fetched: '2026-10-01T09:00:00Z', guest, name, source: older });
        }

        // When - every image held is updated, then again once the registry answers for neither
        const some = await i
            .update(context, { image: '' })
            .then(() => '')
            .catch(String);
        technology.fetch = async (_context, name) => {
            throw new Error(`${name} is out of reach`);
        };
        const guest = await technology.identity(context, 'macos');
        plant(shelf, { fetched: '2026-10-01T09:00:00Z', guest, name: 'macos', source: older });
        const none = await i
            .update(context, { image: '' })
            .then(() => '')
            .catch(String);

        // Then - the first names the one made and the one not; the second names both, each with its own cause
        expect(some).toContain('image.host-failed: macos updated, macos-xcode not updated');
        expect(some).toContain('is not in the registry');
        expect(none).toContain('image.host-failed: macos, macos-xcode not updated');
        expect(none).toContain('next-macos is out of reach');
        expect(none).toContain('next-macos-xcode is out of reach');
    });

    test('a bare build says which images it built and which it did not', async () => {
        // Given - dev and web built, then both files changed, web's to a base the registry does not hold
        const files = new Map([
            [devFile, from(base)],
            ['machines/web.yaml', from(base)],
        ]);
        const [i] = builder(new Technology(), inProcess(), files);
        await i.build(context, { machinefile: `${devFile} machines/web.yaml` });
        files.get(devFile)?.set('plugins', '["git","node"]');
        files.set('machines/web.yaml', from(base.replace(/.{8}$/u, '00000000')));

        // When - every image is built
        const said = await i
            .build(context, { machinefile: '' })
            .then(() => '')
            .catch(String);

        // Then - dev is said built and web not built
        expect(said).toContain('dev built, web not built');
    });

    test('testADeletedImageLeavesNoEntry', async () => {
        // Given - macos fetched
        const technology = new Technology();
        const shelf = inProcess();
        const i = images(technology, shelf);
        await i.update(context, { image: 'macos' });

        // When - it is deleted, then deleted again
        const deleted = await i.delete(context, { image: 'macos' });
        const left = await technology.guests();
        const [, found] = await bookOn(shelf).get(context, 'macos');
        const again = await code(i.delete(context, { image: 'macos' }));

        // Then - no guest and no record stand, and a delete of an image this Mac does not hold is no-image
        expect([deleted, left, found, again]).toStrictEqual([
            { name: 'macos' },
            [],
            false,
            noImage.code,
        ]);
    });

    test('testAnImageWhoseGuestRunsIsNeverDeletedNorReplaced', async () => {
        // Given - macos held at another digest, with its record, and its guest running
        const technology = new Technology();
        const shelf = inProcess();
        const i = images(technology, shelf);
        await fake(technology).fetch(context, 'macos', older);
        plant(shelf, { fetched: '2026-10-01T09:00:00Z', name: 'macos', source: older });
        await fake(technology).start(context, 'macos', {
            lockdown: undefined,
            network: 'behind',
            shares: [],
        });

        // When - it is deleted, then updated
        const deleted = await code(i.delete(context, { image: 'macos' }));
        const asked = technology.asked().length;
        const updated = await code(i.update(context, { image: '' }));

        // Then - both are refused as running, it still runs, and the update asked the hypervisor nothing
        expect([
            deleted,
            updated,
            technology.where('macos'),
            technology.asked().slice(asked),
        ]).toStrictEqual([running.code, running.code, 'behind', []]);
    });

    test('testAGuestMadeByHandUnderAnImagesNameIsNeverTaken', async () => {
        // Given - a guest named macos made by hand, with no record of the engine's fetching
        const technology = new Technology({ disk: 80, name: 'macos' });
        const i = images(technology, inProcess());

        // When - its state is read, it is updated, by its name then with every image held
        const shown = await state(i);
        const updated = await code(i.update(context, { image: 'macos' }));
        const every = await i.update(context, { image: '' });

        // Then - it reads absent, only the update that names it is refused, and the hypervisor was asked nothing
        expect([shown, updated, every, technology.asked()]).toStrictEqual([
            absent,
            occupied.code,
            { current: [], fetched: [] },
            [],
        ]);
    });

    test('testAnUnfinishedFetchDoesNotAuthorizeReplacingAnExistingGuest', async () => {
        // Given - macos with a guest and the record of a fetch that has not ended, its time empty
        const technology = new Technology();
        const shelf = inProcess();
        const i = images(technology, shelf);
        await fake(technology).fetch(context, 'macos', older);
        plant(shelf, { fetched: '', name: 'macos', source: older });

        // When - its state is read, then it is updated
        const before = await state(i);
        const updated = await code(i.update(context, { image: 'macos' }));

        // Then - it reads absent and the update may not touch the guest
        expect([before, updated, await state(i), technology.asked()]).toStrictEqual([
            absent,
            occupied.code,
            absent,
            [`fetch macos ${older}`],
        ]);
    });

    test('testARecordKeptUnderAnotherNameThanItsOwnHoldsNoImage', async () => {
        // Given - a guest named macos, and under that key the record of an image named dev
        const technology = new Technology();
        const shelf = inProcess();
        const i = images(technology, shelf);
        await fake(technology).fetch(context, 'macos', pinned);
        plantAt(shelf, 'macos', { fetched: '2026-10-01T09:00:00Z', name: 'dev', source: pinned });

        // When - its state is read, then it is updated
        const shown = await state(i);
        const updated = await code(i.update(context, { image: 'macos' }));

        // Then - it reads absent, the update is refused, and nothing else was asked
        expect([shown, updated, technology.asked().slice(1)]).toStrictEqual([
            absent,
            occupied.code,
            [],
        ]);
    });

    test('testAnImageThisBuildDoesNotKnowIsRefusedBeforeAnyFetch', async () => {
        // Given - the images of this build
        const technology = new Technology();
        const i = images(technology, inProcess());

        // When - an image this build does not know is updated
        const updated = await code(i.update(context, { image: 'ubuntu' }));

        // Then - it is no image, and nothing was fetched
        expect([updated, technology.asked()]).toStrictEqual([noImage.code, []]);
    });

    test('testAFetchThatFailsLeavesNoEntry', async () => {
        // Given - an image whose source no registry holds
        const technology = new Technology();
        const shelf = inProcess();
        const opened = fake(technology);
        const i = new Images({
            known: [
                {
                    lockdown: false,
                    name: 'macos',
                    source: `${older.slice(0, -1)}2`,
                    system: 'macos',
                },
            ],
            store: new Own({
                book: bookOn(shelf),
                builds: {},
                clock,
                open: async () => await Promise.resolve(opened),
            }),
        });

        // When - it is updated
        const updated = await code(i.update(context, { image: 'macos' }));
        const [, found] = await bookOn(shelf).get(context, 'macos');
        const left = await technology.guests();

        // Then - the hypervisor failed, and neither a record nor a guest is left
        expect([updated, found, left]).toStrictEqual([hostFailed.code, false, []]);
    });

    test('testTheFetchedMacOSImageDeclaresItsLockdown', async () => {
        // Given - what the machines read of an image, over an empty memory
        const lockdown = locks(inProcess());

        // When - macos and an image this build does not know are read
        const read = [await lockdown(context, 'macos'), await lockdown(context, 'ubuntu')];

        // Then - a machine made from macos is locked down, and one of an unknown image declares none
        expect(read).toStrictEqual([true, false]);
    });

    test.each([
        ['an option', '-rf'],
        ['a path that climbs', '../../etc'],
        ['a capital', 'Macos'],
        ['a space', 'mac os'],
        ['too long', `a${'b'.repeat(63)}`],
    ] as const)(
        'a name outside the grammar of an image is refused before the hypervisor is asked anything: %s',
        async (_, name) => {
            // Given - a guest of that name with a record of the engine's own kept under it, as a memory may hold one
            const technology = new Technology({ name });
            const shelf = inProcess();
            const i = images(technology, shelf);
            shelf.plant(
                'machine.images',
                name,
                new TextEncoder().encode(
                    `{"kind":"image-record","name":"dev","source":"${pinned}","fetched":"2026-10-01T09:00:00Z","machinefile":"machines/dev.yaml"}`,
                ),
            );

            // When - it is shown, updated and deleted, and the images listed
            const shown = await code(i.show(context, { image: name }));
            const updated = await code(i.update(context, { image: name }));
            const deleted = await code(i.delete(context, { image: name }));
            const listed = await i.list(context, {});

            // Then - each is no image, the list holds the images of this build alone, and no name reached the hypervisor
            expect([
                shown,
                updated,
                deleted,
                listed.images.map((one) => one.name),
                technology.asked(),
            ]).toStrictEqual([
                noImage.code,
                noImage.code,
                noImage.code,
                ['macos', 'macos-xcode'],
                [],
            ]);
        },
    );

    test('no call of the images declares image.released, a refusal of the old program', () => {
        // Given - the five calls of the images
        const calls = [list, show, update, build, remove];

        // When - the codes each declares are read
        const codes = calls.flatMap((one) => one.errors.map((mode) => mode.code));

        // Then - none is the old program's refusal
        expect(codes.filter((one) => one === 'image.released')).toStrictEqual([]);
    });
});
