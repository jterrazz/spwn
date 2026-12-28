import { background, withMaintenance } from '../../../../../kernel/confirmation/context.ts';
import { held as failureOf } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import {
    base,
    builder,
    code,
    devFile,
    devGuest,
    from,
    plant,
} from '../../../__tests__/image/images.ts';
import { answering } from '../../../__tests__/image/replaced.ts';
import type { Image } from '../../../contract/documents.ts';
import { buildLeft } from '../../../contract/modes.ts';
import {
    buildsLeft,
    leftOf,
    settled,
    taken,
} from '../../../internal/infrastructure/own/interrupted.ts';

const context = background();
// value: the row of that guest, and the repair of it by what is known: nothing, or that it is another one.
const repairs = {
    none: `If nothing of yours is in ${devGuest}, run \`spwn-next images delete ${devGuest} --confirm ${devGuest}\` at a terminal, and type its name when it asks. It removes that guest alone. Your images and machines stay.`,
    other: `The guest ${devGuest} is not one Spwn made. Only you free its name, by renaming that guest with Tart, or deleting it for good with \`TART_HOME=~/.local/share/spwn-next/vms ~/.local/share/spwn-next/tart/tart.app/Contents/MacOS/tart delete ${devGuest}\`. Your images and machines stay.`,
};

function rowOf(proof: 'none' | 'other', doubt: string): Image {
    const row = { name: devGuest, repair: repairs[proof], source: base, state: 'interrupted' };
    const way = { act: 'delete' as const, image: devGuest };
    return {
        ...row,
        system: '',
        ...(proof === 'none' ? { doubt, unproved: 'unkept' as const, way } : {}),
    };
}

// value: dev held whole, and the guest its next build was cut in, up, its identity kept as `proof` says; and what
// settles it as an engine that opens does, `free` saying whether nothing else holds the turn and the images.
async function cut(proof: 'none' | 'other' | 'same') {
    const technology = new Technology({ identity: 'neighbor', name: 'neighbor' });
    const shelf = inProcess();
    const [images, built] = builder(technology, shelf, new Map([[devFile, from(base)]]));
    await technology.create(context, 'dev', 'neighbor');
    plant(shelf, {
        fetched: '2026-10-01T09:00:00Z',
        guest: await technology.identity(context, 'dev'),
        machinefile: devFile,
        name: 'dev',
        recipe: `sha256:${'b'.repeat(64)}`,
        source: base,
        system: 'linux',
    });
    await technology.create(context, devGuest, 'neighbor');
    await technology.boot(context, devGuest, []);
    built.made.set(devGuest, base);
    const identity = await technology.identity(context, devGuest);
    if (proof !== 'none') {
        built.proved.set(devGuest, proof === 'same' ? identity : 'another');
    }
    const leaving = {
        ...built.builds(),
        open: async () => await Promise.resolve(fake(technology)),
    };
    const told: string[] = [];
    const settles = async (free = true) =>
        await settled(
            withMaintenance(context, () => (free ? () => undefined : undefined)),
            leaving,
            (said) => {
                told.push(said);
            },
        );
    const standing = async () => {
        const guests = await technology.guests();
        return guests.map((one) => one.name);
    };
    return {
        ask: async () => await code(images.build(context, { machinefile: devFile })),
        built,
        images,
        leaving,
        needs: async () => {
            const left = await buildsLeft(context, leaving);
            return left.filter((one) => one.urgent);
        },
        settles,
        standing,
        technology,
        told,
    };
}

describe('interrupted', () => {
    test('the guest a build was cut in goes once its identity proves it, and the image stays', async () => {
        // Given - dev whole, and the guest its last build was cut in, up
        const { built, images, needs, settles, standing, technology, told } = await cut('same');
        const dev = await technology.identity(context, 'dev');

        // When - an engine that opened settles it
        const done = await settles();

        // Then - it is gone with its record, dev is the same guest, and nobody is asked anything
        const { images: listed } = await images.list(context, {});
        expect([
            done,
            await standing(),
            [...built.made.keys()],
            (await technology.identity(context, 'dev')) === dev,
            listed.some((one) => one.state === 'interrupted'),
            await needs(),
            told,
        ]).toStrictEqual([
            true,
            ['dev', 'neighbor'],
            [],
            true,
            false,
            [],
            [`${devGuest}, left by an interrupted image build, was removed`],
        ]);
    });

    test('of two guests left, only the proved one goes', async () => {
        // Given - the proved guest of dev, and one under another build name with another identity
        const { built, settles, standing, technology } = await cut('same');
        await technology.create(context, 'build-lab', 'neighbor');
        built.made.set('build-lab', base);
        built.proved.set('build-lab', 'another');

        // When - an engine that opened settles them
        await settles();

        // Then - the other stands, still recorded
        expect([await standing(), [...built.made.keys()]]).toStrictEqual([
            ['build-lab', 'dev', 'neighbor'],
            ['build-lab'],
        ]);
    });

    test('a guest nothing proves is not taken, even when it is handed to be', async () => {
        // Given - the guest a build was cut in, with no identity kept
        const { leaving, standing } = await cut('none');
        const left = await leftOf(context, leaving);

        // When - it is handed to be removed
        const refused = await Promise.all(
            left.map(async (one) => {
                await taken(context, leaving, one);
            }),
        )
            .then(() => 'taken')
            .catch(String);

        // Then - it is refused by its name, and it stands
        expect([refused.includes(devGuest), await standing()]).toStrictEqual([
            true,
            [devGuest, 'dev', 'neighbor'],
        ]);
    });

    test.each(['none', 'other'] as const)(
        'a guest whose kept identity is %s is never touched, and is said with its way out',
        async (proof) => {
            // Given - a guest under the name of a build guest that nothing proves
            const { ask, images, needs, settles, standing, technology } = await cut(proof);
            const doubt = await images
                .delete(context, { image: devGuest })
                .then(String)
                .catch((error: unknown) => failureOf(error)?.seen ?? '');
            const before = technology.asked().length;

            // When - the engine settles, then dev is asked for
            const done = await settles();
            const refused = await ask();

            // Then - nothing was asked of the guests, and the images and the needs name it
            const { images: listed } = await images.list(context, {});
            const [need, ...others] = await needs();
            expect([
                done,
                refused,
                technology.asked().length === before,
                technology.where(devGuest),
                await standing(),
                listed.at(-1),
                await images.show(context, { image: devGuest }),
                need?.repair,
                others,
            ]).toStrictEqual([
                true,
                buildLeft.code,
                true,
                'behind',
                [devGuest, 'dev', 'neighbor'],
                rowOf(proof, doubt),
                rowOf(proof, doubt),
                repairs[proof],
                [],
            ]);
        },
    );

    test.each(['none', 'same'] as const)(
        'images delete of a build guest whose kept identity is %s takes it alone, and the build goes on',
        async (proof) => {
            // Given - a guest a build was cut in, beside dev whole
            const { ask, images, standing } = await cut(proof);

            // When - it is deleted by its own name, then dev is built
            const deleted = await answering(
                devGuest,
                async (asked) => await images.delete(asked, { image: devGuest }),
            );
            const left = await standing();
            const again = await ask();

            // Then - dev was there all along
            expect([deleted, left, again, await standing()]).toStrictEqual([
                { name: devGuest },
                ['dev', 'neighbor'],
                '',
                ['dev', 'neighbor'],
            ]);
        },
    );

    test('images delete of the image stops the guest its build was cut in, and leaves one that is another guest', async () => {
        // Given - the same leftover, proved, and known to be another guest
        const ours = await cut('same');
        const others = await cut('other');

        // When - dev is deleted
        await ours.images.delete(context, { image: 'dev' });
        await others.images.delete(context, { image: 'dev' });

        // Then - only the guest of the build went, stopped first
        expect([
            await ours.standing(),
            await others.standing(),
            others.technology.where(devGuest),
        ]).toStrictEqual([['neighbor'], [devGuest, 'neighbor'], 'behind']);
    });

    test('nothing is touched while an act holds the images, nor when the build runs in this engine', async () => {
        // Given - a proved leftover, and the same guest while this engine builds in it
        const held = await cut('same');
        const live = await cut('same');
        live.built.underway.building.add(devGuest);

        // When - each is settled
        const answers = [await held.settles(false), await live.settles()];

        // Then - the first is asked again later, and the second is no leftover
        const { images: listed } = await live.images.list(context, {});
        expect([
            answers,
            held.technology.where(devGuest),
            live.technology.where(devGuest),
            listed.some((one) => one.state === 'interrupted'),
        ]).toStrictEqual([[false, true], 'behind', 'behind', false]);
    });

    test('a leftover that cannot be removed is a need until it is', async () => {
        // Given - a hypervisor that refuses to stop the guest
        const { needs, settles, standing, technology } = await cut('same');
        const halt = technology.stop.bind(technology);
        technology.stop = async () => {
            await Promise.reject(new Error('it does not stop'));
        };

        // When - it is settled, then settled again once it can be
        const failed = await settles()
            .then(() => '')
            .catch(String);
        const said = await needs();
        technology.stop = halt;
        const done = await settles();

        // Then - the need was there only while the guest was
        expect([failed.includes('it does not stop'), said.length, done]).toStrictEqual([
            true,
            1,
            true,
        ]);
        expect([await needs(), await standing()]).toStrictEqual([[], ['dev', 'neighbor']]);
    });

    test('a build that fails and cannot remove its guest says it as a need at once', async () => {
        // Given - dev missing, a bake that fails and a guest that does not stop
        const { ask, built, images, needs, standing, technology } = await cut('same');
        await images.delete(context, { image: 'dev' });
        built.fail = new Error('bake failed');
        technology.stop = async () => {
            await Promise.reject(new Error('it does not stop'));
        };

        // When - dev is built
        const failed = await ask();

        // Then - the guest it left is named, with its way out
        const [need] = await needs();
        expect([failed, await standing(), need?.says.includes(devGuest)]).toStrictEqual([
            'image.build-failed',
            [devGuest, 'neighbor'],
            true,
        ]);
    });
});
