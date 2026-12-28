import { background } from '../../../../../kernel/confirmation/context.ts';
import { base, devFile, from, older, plantAt, tagged } from '../../../__tests__/image/images.ts';
import { acted, empty, planned, whole, words } from '../../../__tests__/image/plans/planned.ts';
import type { Mac } from '../../../__tests__/image/plans/planned.ts';
import { fetchedAt, held } from '../../../__tests__/image/replaced.ts';

const context = background();

// value: each thing that refuses once what an earlier engine left is settled, or before it can be, laid on a Mac that
// holds the image at another digest, and the refusal.
const settledFirst: Readonly<
    Record<
        string,
        { readonly lay: (mac: Mac, name: string) => Promise<void>; readonly said: string }
    >
> = {
    'a finished copy already named, over an image that runs': {
        lay: async (mac, name) => {
            await named(mac, name);
            const guests = await mac.technology.guests();
            mac.technology.guests = async () =>
                await Promise.resolve(guests.map((one) => ({ ...one, running: true })));
        },
        said: 'image.running',
    },
    'a finished copy already named, and a guest under the name it left': {
        lay: async (mac, name) => {
            await named(mac, name);
            await mac.technology.fetch(context, `next-${name}`, older);
        },
        said: 'image.build-left',
    },
    'a finished copy already named, and a machine under the name it left': {
        lay: async (mac, name) => {
            await named(mac, name);
            await machined(mac, `next-${name}`);
        },
        said: 'image.name-held',
    },
    'a copy never made, and a machine under its name': {
        lay: async (mac, name) => {
            plantAt(mac.shelf, `next-${name}`, { fetched: '', name, source: older });
            await machined(mac, `next-${name}`);
        },
        said: 'image.name-held',
    },
};

// value: a swap cut once the copy took the name of the image, its record still kept under the name it left.
async function named({ guest, shelf }: Mac, name: string): Promise<void> {
    plantAt(shelf, `next-${name}`, { fetched: fetchedAt, guest, name, source: older });
    await Promise.resolve();
}

async function machined({ built, technology }: Mac, name: string): Promise<void> {
    await technology.fetch(context, name, older);
    built.machines.add(name);
}

// value: two Machinefiles, the second of which cannot be built, and why.
const labFile = 'machines/lab.yaml';
const second: Readonly<
    Record<string, { readonly base: string; readonly guest?: string; readonly said: string }>
> = {
    'a base named by a tag': { base: tagged, said: 'image.unpinned' },
    'a guest made by hand under its build name': {
        base,
        guest: 'build-lab',
        said: 'image.name-held',
    },
    'a guest made by hand under its own name': { base, guest: 'lab', said: 'image.name-held' },
};

describe('alike', () => {
    test.each(
        Object.keys(settledFirst).flatMap((why) => ['macos', 'dev'].map((name) => ({ name, why }))),
    )('$name is refused by its plan in the words of its call: $why', async ({ name, why }) => {
        // Given - an image this Mac holds, what an earlier engine left of its update, and what stands in the way
        const mac = await held(name);
        await settledFirst[why]?.lay(mac, name);
        const before = await whole(mac);

        // When - it is planned, then asked for
        const plan = await words(planned(mac, name));
        const after = await whole(mac);
        const call = await words(mac.ask(name));

        // Then - both say the same words, and the plan changed nothing
        expect(plan).toContain(settledFirst[why]?.said ?? 'none');
        expect([plan, after]).toStrictEqual([call, before]);
    });

    test.each(
        ['macos', 'dev'].flatMap((name) => [
            { guest: undefined, name, why: 'no identity was kept' },
            { guest: 'another', name, why: 'it is another guest' },
        ]),
    )(
        '$name is refused by its plan in the words of its call over an unfinished copy that is not proved: $why',
        async ({ guest, name }) => {
            // Given - a Mac without the image, a copy of it an earlier engine never finished, and a guest under its name
            const mac = empty();
            await mac.technology.fetch(context, `next-${name}`, older);
            plantAt(mac.shelf, `next-${name}`, {
                fetched: '',
                name,
                source: older,
                ...(guest !== undefined && { guest }),
            });
            const before = await whole(mac);

            // When - it is planned, then asked for
            const plan = await words(planned(mac, name));
            const after = await whole(mac);
            const call = await words(acted(mac, name));

            // Then - both say what the copy left, and neither changed anything
            expect(plan).toContain('image.build-left');
            expect([plan, after, await whole(mac)]).toStrictEqual([call, before, before]);
        },
    );

    test.each([
        { name: 'macos', said: 'image.occupied' },
        { name: 'dev', said: 'image.name-held' },
    ])(
        'a first $name is refused by its plan in the words of its call when a guest has its name',
        async ({ name, said }) => {
            // Given - a guest made by hand under the name of the image
            const mac = empty();
            await mac.technology.fetch(context, name, older);
            const before = await whole(mac);

            // When - it is planned, then asked for
            const plan = await words(planned(mac, name));
            const after = await whole(mac);
            const call = await words(acted(mac, name));

            // Then - both say the name is held, and the plan changed nothing
            expect(plan).toContain(said);
            expect([plan, after]).toStrictEqual([call, before]);
        },
    );

    test.each(Object.keys(second))(
        'several Machinefiles are refused whole, by their build as by their plan, when the second has %s',
        async (why) => {
            // Given - a Machinefile that builds, then one that does not
            const { base: source, guest, said } = second[why] ?? { base, said: 'none' };
            const mac = empty(
                new Map([
                    [devFile, from(base)],
                    [labFile, from(source)],
                ]),
            );
            if (guest !== undefined) {
                await mac.technology.fetch(context, guest, older);
            }
            const before = await whole(mac);

            // When - both are planned, then built, in one call
            const machinefile = `${devFile} ${labFile}`;
            const plan = await words(mac.images.building(context, { machinefile }));
            const call = await words(mac.images.build(context, { machinefile }));

            // Then - both say the same words, and the first image was not made
            expect(plan).toContain(said);
            expect([call, await whole(mac)]).toStrictEqual([plan, before]);
        },
    );

    test('several Machinefiles that build are made in the order they are named', async () => {
        // Given - two Machinefiles that build
        const mac = empty(
            new Map([
                [devFile, from(base)],
                [labFile, from(base)],
            ]),
        );

        // When - both are built in one call
        const built = await mac.images.build(context, { machinefile: `${labFile} ${devFile}` });

        // Then - each was made
        expect(built).toStrictEqual({ built: ['lab', 'dev'], current: [] });
    });
});
