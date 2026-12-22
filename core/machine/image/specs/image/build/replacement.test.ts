import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { verified } from '../../../../hypervisor/contract/hypervisor.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { recipeOf } from '../../../internal/domain/image.ts';
import { Images } from '../../../internal/infrastructure/own/store.ts';
import {
    base,
    bookOn,
    builder,
    Built,
    clock,
    devFile,
    from,
    images,
    older,
    plant,
    xcode,
} from '../__setup__/images.ts';

const context = background();

async function interrupted(action: string, fault: string) {
    const technology = new Technology({ name: 'neighbor', disk: 12, identity: 'other' })
        .registry(older, 'macos')
        .registry(base, 'linux');
    const shelf = inProcess();
    const opened = fake(technology);
    const { receipt } = await opened.fetch(context, 'original', older, 'image');
    if (!receipt) {
        throw new Error('missing receipt');
    }
    plant(shelf, {
        name: 'original',
        fetched: '2026-10-01T09:00:00Z',
        source: older,
        guest: receipt.identity,
    });
    const before = await shelf.all(context);
    const [asked, cancel] = withCancel(context);
    const built = new Built((name) => technology.where(name) !== '');
    const builds = built.builds();
    const store = new Images({
        book: bookOn(shelf),
        builds: {
            ...builds,
            bake: async () => {
                if (fault === 'cancel') {
                    cancel();
                    throw new Error('cancel');
                }
                if (fault === 'no space') {
                    throw new Error('no space');
                }
                await Promise.resolve();
            },
        },
        clock: () => {
            if (fault === 'stamp') {
                throw new Error('stamp');
            }
            return clock();
        },
        open: async () => await Promise.resolve(opened),
    });
    if (action === 'fetch') {
        const fetch = technology.fetch.bind(technology);
        technology.fetch = async (...args) => {
            if (fault === 'cancel') {
                cancel();
            }
            if (fault === 'no space' || fault === 'clone') {
                throw new Error(fault);
            }
            return await fetch(...args);
        };
    } else if (fault === 'clone') {
        technology.create = async () => await Promise.reject(new Error('clone'));
    }

    return { asked, before, opened, receipt, shelf, store, technology };
}

describe('replacement', () => {
    test.each(['dev', 'macos'])(
        'refuses before withdrawing the stopped %s on every attempt',
        async (name) => {
            // Given - a stopped disk, a second guest and completed records from the previous engine
            const technology = new Technology({
                name: 'neighbor',
                disk: 40,
                identity: 'other',
            }).registry(older, 'macos');
            const shelf = inProcess();
            const opened = fake(technology);
            const { receipt } = await opened.fetch(context, name, older, 'image');
            if (!receipt) {
                throw new Error('missing receipt');
            }
            const fetched = '2026-10-01T09:00:00Z';
            plant(shelf, { name, fetched, source: older, guest: receipt.identity });
            plant(shelf, { name: 'neighbor', fetched, source: older, guest: 'other' });
            const before = await shelf.all(context);
            const files = new Map([[devFile, from(base)]]);

            // When - the same replacement is attempted by two consecutive engines
            async function attempt() {
                const call =
                    name === 'macos'
                        ? images(technology, shelf).update(context, { image: name })
                        : builder(technology, shelf, files)[0].build(context, {
                              machinefile: devFile,
                          });
                const message = await call.then(() => 'accepted', String);

                return [
                    message.includes('machines/new-name.yaml'),
                    await shelf.all(context),
                    technology.asked(),
                    await technology.identity(context, 'neighbor'),
                ];
            }
            const both = [await attempt(), await attempt()];

            // Then - the original receipt still works and the record bytes and neighbor survive
            const expected = [true, before, [`fetch ${name} ${older}`], 'other'];
            expect(both).toStrictEqual([expected, expected]);
            await verified(opened, context, name, { receipt, running: false });
            await receipt.release();
        },
    );

    test.each(['dev', 'macos'])(
        'a missing guest cannot release an occupied %s record',
        async (name) => {
            // Given - a completed image record with no corresponding guest after interruption
            const technology = new Technology({ name: 'neighbor', disk: 12 });
            const shelf = inProcess();
            plant(shelf, {
                name,
                fetched: '2026-10-01T09:00:00Z',
                source: older,
                guest: 'missing',
            });
            const before = await shelf.all(context);

            // When - the user requests that name again
            const call =
                name === 'macos'
                    ? images(technology, shelf).update(context, { image: name })
                    : builder(technology, shelf, new Map([[devFile, from(base)]]))[0].build(
                          context,
                          { machinefile: devFile },
                      );
            const message = await call.then(() => '', String);

            // Then - uncertainty leaves the prior claim intact
            expect([
                message.includes('machines/new-name.yaml'),
                await shelf.all(context),
                technology.asked(),
            ]).toStrictEqual([true, before, []]);
        },
    );

    test.each(['dev', 'macos'])('a folded alias also reserves %s', async (name) => {
        // Given - the disk belongs to a guest whose name differs only by case
        const technology = new Technology({ name: name.toUpperCase(), disk: 12 });
        const shelf = inProcess();

        // When - a fetch or build asks for the lower-case name
        const call =
            name === 'macos'
                ? images(technology, shelf).update(context, { image: name })
                : builder(technology, shelf, new Map([[devFile, from(base)]]))[0].build(context, {
                      machinefile: devFile,
                  });
        const message = await call.then(() => '', String);

        // Then - the build guest is never started
        expect([
            message.includes('machines/new-name.yaml'),
            await shelf.all(context),
            technology.asked(),
        ]).toStrictEqual([true, [], []]);
    });

    test.each(
        ['cancel', 'no space', 'clone', 'stamp'].flatMap((fault) =>
            ['fetch', 'build'].map((action) => ({ action, fault })),
        ),
    )('a separate $action leaves the original usable after $fault', async ({ action, fault }) => {
        // Given - the user follows the repair with a fresh name and the new operation fails
        const { asked, before, opened, receipt, shelf, store, technology } = await interrupted(
            action,
            fault,
        );

        // When - the operation rolls back and the store reopens
        const recipe = recipeOf(devFile, from(base).get('vm'), `sha256:${'a'.repeat(64)}`);
        const call =
            action === 'build'
                ? store.build(asked, recipe)
                : store.fetch(asked, {
                      name: 'macos',
                      source: older,
                      lockdown: true,
                      system: 'macos',
                  });
        const message = await call.then(() => '', String);

        // Then - both other disks and every byte of the original record remain available
        await verified(opened, context, 'original', { receipt, running: false });
        const [kept] = await bookOn(shelf).get(context, 'original');
        expect([
            message.includes(fault),
            kept?.guest,
            await shelf.all(context),
            await technology.identity(context, 'neighbor'),
            await technology.guests(),
        ]).toStrictEqual([
            true,
            receipt.identity,
            before,
            'other',
            [
                { name: 'neighbor', disk: 12, running: false },
                { name: 'original', disk: 50, running: false },
            ],
        ]);
        await receipt.release();
    });

    test('a named update ignores an unrelated interrupted fetch', async () => {
        // Given - the previous engine left a claim for a different image
        const technology = new Technology().registry(xcode, 'macos');
        const shelf = inProcess();
        plant(shelf, {
            name: 'macos',
            fetched: '2026-10-01T09:00:00Z',
            source: older,
            guest: 'missing',
        });
        const before = await bookOn(shelf).get(context, 'macos');

        // When - a free name is requested
        const done = await images(technology, shelf).update(context, { image: 'macos-xcode' });

        // Then - only that target is fetched and the first claim is untouched
        expect([done, await bookOn(shelf).get(context, 'macos'), technology.asked()]).toStrictEqual(
            [{ current: [], fetched: ['macos-xcode'] }, before, [`fetch macos-xcode ${xcode}`]],
        );
    });
});
