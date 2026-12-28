import { background } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { clock, code, devGuest, pinned, plantAt } from '../../../__tests__/image/images.ts';
import { fetchedAt, held, listed, names } from '../../../__tests__/image/replaced.ts';
import { reclaimable } from '../../../composition.ts';
import { noImage } from '../../../contract/modes.ts';

const context = background();

// value: a refusal as a person reads it: its code, what it is about, and its way out.
async function refusal(asked: Promise<unknown>): Promise<readonly [string, string, string]> {
    const error = await asked.then(() => undefined).catch(failure);
    return [error?.mode.code ?? '', error?.subject ?? '', error?.repair ?? ''];
}

describe('care', () => {
    test.each(names)(
        'an engine that opens never replaces %s while its guest is there',
        async (name) => {
            // Given - a whole copy beside the image it was made for
            const { guest, left, opens, shelf, technology } = await held(name);
            const next = `next-${name}`;
            await technology.fetch(context, next, pinned);
            const copy = await technology.identity(context, next);
            plantAt(shelf, next, { fetched: fetchedAt, guest: copy, name, source: pinned });
            const acts = technology.asked().length;

            // When - an engine opens
            const done = await opens();

            // Then - both stand, and nobody is asked anything
            expect([
                done,
                technology.asked().length === acts,
                await technology.identity(context, name),
                await technology.identity(context, next),
                await left(),
            ]).toStrictEqual([true, true, guest, copy, []]);
        },
    );

    test.each(names)(
        'a guest under next-%s with no record is said with its way out',
        async (name) => {
            // Given - a guest nothing records under the name of a copy
            const { doctor, images, technology } = await held(name);
            const next = `next-${name}`;
            await technology.create(context, next, 'neighbor');

            // When - the images are listed, and the doctor asks what is left
            const { images: rows } = await images.list(context, {});
            const row = rows.find((one) => one.name === next);
            const [need, ...others] = await doctor();

            // Then - both name it and what removes it alone
            const out = `The guest ${next} is not one Spwn made. Only you free its name, by renaming that guest with Tart, or deleting it for good with \`TART_HOME=~/.local/share/spwn-next/vms ~/.local/share/spwn-next/tart/tart.app/Contents/MacOS/tart delete ${next}\`.`;
            expect([
                row?.state,
                row?.repair?.startsWith(out),
                row?.way,
                need?.says.includes(next),
                need?.repair === row?.repair,
                others,
            ]).toStrictEqual(['interrupted', true, undefined, true, true, []]);
        },
    );

    test('an image nothing knows is said unknown with no hypervisor there', async () => {
        // Given - a Mac whose hypervisor does not answer
        const { images, technology } = await held('macos');
        technology.guests = async () => await Promise.reject(new Error('no hypervisor'));

        // When - an image nothing knows is shown
        const said = await code(images.show(context, { image: 'ghost' }));

        // Then - its name alone is refused
        expect(said).toBe(noImage.code);
    });

    test('the needs of this Mac are read without its hypervisor while no record says anything was left', async () => {
        // Given - a Mac whose hypervisor is not there, and a memory with no image
        const disks = reclaimable({
            builds: {},
            clock,
            open: async () => await Promise.reject(new Error('no hypervisor')),
            recipes: undefined,
            shelf: inProcess(),
        });

        // When - its needs are read
        const needs = await disks.left(context);

        // Then - there is none
        expect(needs).toStrictEqual([]);
    });

    test('a copy cut before its identity was kept is never said to be worth asking again', async () => {
        // Given - the record of a copy with no end, and a guest under its name
        const { ask, shelf, technology } = await held('macos');
        plantAt(shelf, 'next-macos', { fetched: '', name: 'macos', source: pinned });
        await technology.create(context, 'next-macos', 'neighbor');

        // When - macos is updated
        const [refused, about, repair] = await refusal(ask('macos'));

        // Then - the way out names that guest
        expect([
            refused,
            /ask again/iu.test(about),
            repair.includes('spwn-next images delete next-macos --confirm next-macos'),
            repair.includes('<guest>'),
        ]).toStrictEqual(['image.build-left', false, true, false]);
    });

    test('a copy that is gone is never said to be there', async () => {
        // Given - a whole copy deleted with Tart, and macos whose identity cannot be read
        const { ask, shelf, technology } = await held('macos');
        const copy = { fetched: fetchedAt, guest: 'gone', name: 'macos', source: pinned };
        plantAt(shelf, 'next-macos', copy);
        technology.identity = async () => await Promise.reject(new Error('unread'));

        // When - macos is updated
        const [refused, about] = await refusal(ask('macos'));

        // Then - the guest in doubt is the one under macos
        expect([
            refused,
            about.includes('guest there'),
            about.includes('the guest macos'),
        ]).toStrictEqual(['image.build-left', false, true]);
    });

    test.each(['build', 'delete'])(
        'a project image whose clean-up failed is taken away by its next %s',
        async (first) => {
            // Given - no dev, and a build that fails after its image is made and cannot remove it
            const { ask, built, images, technology } = await held('dev');
            await images.delete(context, { image: 'dev' });
            const erase = technology.delete.bind(technology);
            technology.delete = async () => {
                await Promise.reject(new Error('refused'));
            };
            const failed = await code(ask('dev'));
            technology.delete = erase;
            built.made.clear();
            await technology.delete(context, devGuest);

            // When - dev is asked for again, one way or the other
            const deleted =
                first === 'delete' ? await code(images.delete(context, { image: 'dev' })) : '';
            const there = await listed(technology);
            const done = await code(ask('dev'));

            // Then - the guest left goes, and dev is made
            expect([failed, deleted, there.includes('dev'), done]).toStrictEqual([
                'image.build-failed',
                '',
                first === 'build',
                '',
            ]);
        },
    );
});
