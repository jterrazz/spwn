import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { taken } from '../../../../hypervisor/contract/modes.ts';
import {
    base,
    bookOn,
    builder,
    code,
    devFile,
    devGuest,
    from,
    plant,
} from '../../../__tests__/image/images.ts';
import { here } from '../../../contract/images.ts';
import { buildFailed } from '../../../contract/modes.ts';
import { digest } from '../../../internal/application/digest.ts';

const context = background();

// value: a hypervisor that refuses every make as the name taken.
function takenOnCreate(opened: Hypervisor): Hypervisor {
    return {
        console: async (asked, name, lines) => await opened.console(asked, name, lines),
        create: async (_asked, name) => await Promise.reject(taken.of(name)),
        delete: async (asked, name, expected) => {
            await opened.delete(asked, name, expected);
        },
        exec: async (asked, name, command) => await opened.exec(asked, name, command),
        fetch: async (...args) => await opened.fetch(...args),
        identity: async (asked, name) => (await opened.identity?.(asked, name)) ?? '',
        guests: async (asked) => await opened.guests(asked),
        leased: async (asked, name) => await opened.leased(asked, name),
        located: async (asked, name) => await opened.located(asked, name),
        opened: async (asked, onNetwork, lockdown) =>
            await opened.opened(asked, onNetwork, lockdown),
        rename: async (asked, was, to) => {
            await opened.rename(asked, was, to);
        },
        resize: async (asked, name, size) => {
            await opened.resize(asked, name, size);
        },
        sized: async (asked, name) => await opened.sized(asked, name),
        start: async (asked, name, start) => {
            await opened.start(asked, name, start);
        },
        stop: opened.stop.bind(opened),
    };
}

describe('closed', () => {
    test('an image is whole only once a guest made from it refused the public password: a build that cannot prove it leaves nothing', async () => {
        // Given - a build whose guest said it was locked, and whose image still opens
        const technology = new Technology();
        const shelf = inProcess();
        const [i, b] = builder(technology, shelf, new Map([[devFile, from(base)]]));
        b.open = new Error('exit 3');

        // When - its image is built
        const built = await code(i.build(context, { machinefile: devFile }));
        const [, found] = await bookOn(shelf).get(context, 'dev');

        // Then - it is refused, with no image, no guest and no record left
        expect([built, b.sealed.length, b.read, await technology.guests()]).toStrictEqual([
            buildFailed.code,
            1,
            [devGuest],
            [],
        ]);
        expect([found, [...b.made.keys()]]).toStrictEqual([false, []]);
    });

    test('a guest that cannot be made from the image fails the build, and leaves nothing', async () => {
        // Given - a hypervisor that makes the image, and no guest from it
        const technology = new Technology();
        const shelf = inProcess();
        const [i, b] = builder(technology, shelf, new Map([[devFile, from(base)]]));
        b.wakes = async () => {
            if (technology.asked().some((said) => said.startsWith(`create ${devGuest}`))) {
                throw new Error('it did not answer');
            }
            await Promise.resolve();
        };

        // When - its image is built
        const built = await code(i.build(context, { machinefile: devFile }));

        // Then - it is refused, with no image, no guest and no record of one left
        expect([built, b.read, await technology.guests(), [...b.made.keys()]]).toStrictEqual([
            buildFailed.code,
            [],
            [],
            [],
        ]);
    });

    test('an image built before a build read it back is marked, with the build that closes it, and is never taken for current', async () => {
        // Given - dev as an earlier build recorded it, from the very Machinefile it is asked from
        const technology = new Technology({ identity: 'mine', name: 'dev' });
        const shelf = inProcess();
        const file = from(base);
        const [i, b] = builder(technology, shelf, new Map([[devFile, file]]));
        plant(shelf, {
            fetched: '2026-11-30T09:00:00Z',
            guest: 'mine',
            machinefile: devFile,
            name: 'dev',
            recipe: digest(file),
            source: base,
            system: 'linux',
        });

        // When - it is shown, then every image is updated, then it is shown again
        const before = await i.show(context, { image: 'dev' });
        const foretold = await i.building(context, { machinefile: devFile });
        const updated = await i.build(context, { machinefile: '' });
        const after = await i.show(context, { image: 'dev' });
        const again = await i.build(context, { machinefile: '' });

        // Then - it says what it may still open to and what closes it, is built again, then says nothing
        expect(before).toMatchObject({
            state: here,
            way: { act: 'again', image: 'dev', machinefile: devFile },
        });
        expect(before.repair).toMatch(
            /The public password of its base may still open it\.[^]*images build /u,
        );
        expect(JSON.stringify(foretold)).not.toContain('Leave dev as it is');
        expect([updated.built, b.read, after.repair, again]).toStrictEqual([
            ['dev'],
            [devGuest],
            undefined,
            { built: [], current: ['dev'] },
        ]);
    });

    test.each([
        { asks: true, guest: undefined, kept: 'none, as 0.1.0 left it' },
        { asks: false, guest: 'mine', kept: 'its own' },
    ])(
        'its mark says a name will be asked only when it is, of an identity kept: $kept',
        async ({ asks, guest }) => {
            // Given - dev as an earlier build recorded it, with the identity of its guest or without
            const technology = new Technology({ identity: 'mine', name: 'dev' });
            const shelf = inProcess();
            const file = from(base);
            const [i] = builder(technology, shelf, new Map([[devFile, file]]));
            plant(shelf, {
                fetched: '2026-11-30T09:00:00Z',
                ...(guest !== undefined && { guest }),
                machinefile: devFile,
                name: 'dev',
                recipe: digest(file),
                source: base,
                system: 'linux',
            });

            // When - it is shown, then the build its mark names is run
            const { repair = '' } = await i.show(context, { image: 'dev' });
            const built = await code(i.build(context, { machinefile: devFile }));

            // Then - the mark says so exactly when the build asks
            expect([repair.includes('asks you to type its name first'), built]).toStrictEqual([
                asks,
                asks ? 'image.unproved' : '',
            ]);
        },
    );

    test('testABuildWhoseImageIsTakenLeavesNoBuildGuest', async () => {
        // Given - a hypervisor that refuses every make as the name taken
        const technology = new Technology();
        const [i, b] = builder(technology, inProcess(), new Map([[devFile, from(base)]]), {
            opened: takenOnCreate(fake(technology)),
        });

        // When - the image is built
        const built = await code(i.build(context, { machinefile: devFile }));
        const left = await technology.guests();

        // Then - it failed, and left no build guest and no record of it
        expect([built === '', left, [...b.made.keys()]]).toStrictEqual([false, [], []]);
    });
});
