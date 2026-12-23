import { planning } from '../../../../../kernel/call/call.ts';
import type { Plan } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { own } from '../../../composition.ts';
import {
    base,
    builder,
    Built,
    clock,
    code,
    devFile,
    devGuest,
    from,
    older,
    pinned,
    plant,
    plantAt,
    read,
    tagged,
} from '../__setup__/images.ts';
import { fetchedAt, held, listed } from '../__setup__/replaced.ts';

const context = background();

type Mac = Awaited<ReturnType<typeof held>>;

async function planned({ images }: Pick<Mac, 'images'>, name: string): Promise<Plan> {
    return await (name === 'macos'
        ? images.updating(context, { image: name })
        : images.building(context, { machinefile: devFile }));
}

async function asked({ images }: Pick<Mac, 'images'>, name: string): Promise<unknown> {
    return await (name === 'macos'
        ? images.update(context, { image: name })
        : images.build(context, { machinefile: devFile }));
}

// value: all a plan may not change: the records kept, the guests there, what the hypervisor was asked to do, and the
// builds written down.
async function whole({ built, shelf, technology }: Pick<Mac, 'built' | 'shelf' | 'technology'>) {
    return [
        await shelf.all(context),
        await technology.guests(),
        [...technology.asked()],
        [...built.made],
        [...built.baked],
    ];
}

// value: a Mac that holds nothing, over the project it is handed.
function empty(files = new Map([[devFile, from(base)]])) {
    const technology = new Technology().registry(pinned, 'macos').registry(older, 'macos');
    const shelf = inProcess();
    const [images, built] = builder(technology, shelf, files);
    return { built, images, shelf, technology };
}

// value: each thing that refuses a new copy, laid on a Mac that holds the image at another digest.
const refusals: Readonly<Record<string, (mac: Mac, name: string) => Promise<void> | void>> = {
    'a copy that is another guest': async ({ technology }, name) => {
        await technology.fetch(context, `next-${name}`, older);
    },
    'a machine under the name of the copy': async ({ built, technology }, name) => {
        await technology.fetch(context, `next-${name}`, older);
        built.machines.add(`next-${name}`);
    },
    'an image that runs': async ({ technology }, name) => {
        technology.guests = async () => await Promise.resolve([{ disk: 50, name, running: true }]);
    },
    'the record of another image under the name of the copy': ({ shelf }, name) => {
        plant(shelf, { fetched: fetchedAt, name: `next-${name}`, source: older });
    },
};

// value: what a call answers in words, its refusal whole.
async function words(asked: Promise<unknown>): Promise<string> {
    return await asked.then(() => '', String);
}

// value: each thing that refuses once what an earlier engine left is settled, or before it can be, laid on a Mac that
// holds the image at another digest, and the refusal.
const settledFirst: Readonly<
    Record<string, { readonly lay: (mac: Mac, name: string) => Promise<void>; readonly said: string }>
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

describe('plans', () => {
    test.each(
        Object.keys(settledFirst).flatMap((why) =>
            ['macos', 'dev'].map((name) => ({ name, why })),
        ),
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
            const call = await words(asked(mac, name));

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
            const call = await words(asked(mac, name));

            // Then - both say the name is held, and the plan changed nothing
            expect(plan).toContain(said);
            expect([plan, after]).toStrictEqual([call, before]);
        },
    );

    test.each(Object.keys(second))(
        'several Machinefiles are refused whole, by their build as by their plan, when the second has %s',
        async (why) => {
            // Given - a Machinefile that builds, then one that does not
            const { base: source = base, guest, said } = second[why] ?? { base, said: 'none' };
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

    test.each(
        Object.keys(refusals).flatMap((why) => ['macos', 'dev'].map((name) => ({ name, why }))),
    )('$name is refused by its plan as by its call: $why', async ({ name, why }) => {
        // Given - an image this Mac holds at another digest, and what stands in the way of its new copy
        const mac = await held(name);
        await refusals[why]?.(mac, name);
        const before = await whole(mac);

        // When - it is planned, then asked for
        const plan = await code(planned(mac, name));
        const after = await whole(mac);
        const call = await code(mac.ask(name));

        // Then - both say the same refusal, and the plan changed nothing
        expect(plan).toMatch(/^image\./u);
        expect([plan, after]).toStrictEqual([call, before]);
    });

    test.each(['macos', 'dev'])(
        '%s is refused for room by its plan as by its call',
        async (name) => {
            // Given - a Mac with less free space than the new copy may take
            const mac = await held(name, 3);

            // When - it is planned, then asked for
            const said = [await code(planned(mac, name)), await code(mac.ask(name))];

            // Then - both say there is no room
            expect(said).toStrictEqual(['image.no-room', 'image.no-room']);
        },
    );

    test.each([
        { files: from(tagged), refused: 'image.unpinned', why: 'a base named by a tag' },
        { files: new Map<string, string>(), refused: 'image.no-recipe', why: 'no image named' },
    ])('a build is refused by its plan as by its call: $why', async ({ files, refused }) => {
        // Given - a Machinefile no image is built from
        const mac = empty(new Map([[devFile, files]]));
        const before = await whole(mac);

        // When - its build is planned, then asked for
        const plan = await code(planned(mac, 'dev'));
        const after = await whole(mac);
        const call = await code(mac.images.build(context, { machinefile: devFile }));

        // Then - both say the same refusal, and the plan changed nothing
        expect([plan, call, after]).toStrictEqual([refused, refused, before]);
    });

    test('a build whose guest Spwn did not make has the name is refused by its plan as by its call', async () => {
        // Given - a guest made by hand under the name the build needs
        const mac = empty();
        await mac.technology.fetch(context, devGuest, older);

        // When - the build is planned, then asked for
        const plan = await code(planned(mac, 'dev'));
        const call = await code(mac.images.build(context, { machinefile: devFile }));

        // Then - both say the name is held
        expect([plan, call]).toStrictEqual(['image.name-held', 'image.name-held']);
    });

    test('an update of an image nothing knows is refused by its plan', async () => {
        // Given - a Mac that holds nothing
        const { images } = empty();

        // When - an unknown image is planned
        const said = await code(images.updating(context, { image: 'nowhere' }));

        // Then - it is no image
        expect(said).toBe('image.no-image');
    });

    test.each(['macos', 'dev'])(
        '%s held at another digest is planned beside the old one, and the call changes what the plan names',
        async (name) => {
            // Given - an image this Mac holds at another digest
            const mac = await held(name);
            const before = await whole(mac);

            // When - its new copy is planned, then made
            const plan = await planned(mac, name);
            const after = await whole(mac);
            await mac.ask(name);
            const guests = await listed(mac.technology);

            // Then - the plan says the room, the swap and each name the call used, and changed nothing itself
            const made =
                name === 'macos'
                    ? `Fetch macos from ${pinned} as next-macos`
                    : `Build dev from ${devFile} as next-dev, in build-dev, starting from ${base}`;
            expect(plan).toStrictEqual({
                steps: [
                    `${made}, up to 50 GB beside the old one, 500 GB free`,
                    `Delete the old ${name} and its disk, then give its name to next-${name}`,
                ],
                writes: [
                    `machine.images/${name}`,
                    `vms/vms/${name}`,
                    `machine.images/next-${name}`,
                    `vms/vms/next-${name}`,
                    ...(name === 'dev' ? ['machine.machines/build-dev', 'vms/vms/build-dev'] : []),
                ],
            });
            expect([after, guests]).toStrictEqual([before, ['neighbor', name].toSorted()]);
        },
    );

    test('an image already at its digest is left as it is', async () => {
        // Given - the pinned image, just fetched
        const mac = empty();
        await mac.images.update(context, { image: 'macos' });
        const before = await whole(mac);

        // When - its update is planned, alone and with every other
        const plans = [
            await planned(mac, 'macos'),
            await mac.images.updating(context, { image: '' }),
        ];

        // Then - nothing would change
        const left = {
            steps: ['Leave macos as it is: it is at the digest this build pins'],
            writes: [],
        };
        expect([plans, await whole(mac)]).toStrictEqual([[left, left], before]);
    });

    test('a doubtful image is said to need a person, with its replacement', async () => {
        // Given - an image whose record kept no identity, as v0.1.0 left it
        const mac = await held('macos');
        plant(mac.shelf, { fetched: fetchedAt, name: 'macos', source: older });

        // When - its update is planned, then asked for with nobody to answer
        const plan = await planned(mac, 'macos');
        const call = await code(mac.ask('macos'));

        // Then - the question comes first
        expect([plan.steps[0], plan.steps.length, call]).toStrictEqual([
            'Ask a person its name first: Spwn cannot tell whether it made the guest macos',
            3,
            'image.unproved',
        ]);
    });

    test('a finished copy an earlier engine left is finished, and nothing more is made', async () => {
        // Given - an image whose new copy was whole when the engine died
        const mac = await held('macos');
        await mac.technology.fetch(context, 'next-macos', pinned);
        const guest = await mac.technology.identity(context, 'next-macos');
        mac.shelf.plant(
            'machine.images',
            'next-macos',
            new TextEncoder().encode(
                JSON.stringify({
                    fetched: fetchedAt,
                    guest,
                    kind: 'image-record',
                    name: 'macos',
                    source: pinned,
                }),
            ),
        );
        const before = await whole(mac);

        // When - its update is planned, then asked for
        const plan = await planned(mac, 'macos');
        const after = await whole(mac);
        const call = await mac.ask('macos');

        // Then - only the swap is left to do, and that is all the call did
        expect(plan.steps).toStrictEqual([
            'Finish the update of macos an earlier engine left, its new copy whole',
        ]);
        expect([after, call, await listed(mac.technology)]).toStrictEqual([
            before,
            { current: [], fetched: ['macos'] },
            ['macos', 'neighbor'],
        ]);
    });

    test('an update of every image says the refusal of one beside what the others change', async () => {
        // Given - two images held at another digest, one of which has the name of its copy taken
        const mac = await held('macos');
        await mac.technology.fetch(context, 'macos-xcode', older);
        const guest = await mac.technology.identity(context, 'macos-xcode');
        plant(mac.shelf, { fetched: fetchedAt, guest, name: 'macos-xcode', source: older });
        await mac.technology.fetch(context, 'next-macos-xcode', older);

        // When - every image is planned
        const { steps, writes } = await mac.images.updating(context, { image: '' });

        // Then - the first is replaced, and the second refused with why
        expect([steps.length, steps[2]?.startsWith('Refuse macos-xcode: image.')]).toStrictEqual([
            3,
            true,
        ]);
        expect(writes.some((one) => one.includes('xcode'))).toBe(false);
    });

    test('with nothing held, an update and a build of every image say there is nothing to do', async () => {
        // Given - a Mac that holds nothing
        const { images } = empty();

        // When - both are planned
        const plans = [
            await images.updating(context, { image: '' }),
            await images.building(context, { machinefile: '' }),
        ];

        // Then - each says so
        expect(plans).toStrictEqual([
            { steps: ['Fetch nothing: this Mac holds no image this build pins'], writes: [] },
            { steps: ['Build nothing: no image was built on this Mac'], writes: [] },
        ]);
    });

    test.each([
        { call: 'images.update', input: '{"image":"macos"}' },
        { call: 'images.build', input: `{"machinefile":"${devFile}"}` },
    ])('$call asked for its plan answers it and makes nothing', async ({ call, input }) => {
        // Given - the calls of a Mac that holds nothing
        const technology = new Technology().registry(pinned, 'macos').registry(base, 'linux');
        const project = new Map([[devFile, from(base)]]);
        const calls = own({
            builds: new Built(() => false).builds(),
            clock,
            open: async () => await Promise.resolve(fake(technology)),
            recipes: { read: read(project) },
            shelf: inProcess(),
        });

        // When - it is asked in a context that plans
        const plan = await calls
            .find((one) => one.meta().name === call)
            ?.invoke(planning(context), input);

        // Then - it answers its steps, and the hypervisor made nothing
        expect(plan).toMatchObject({ steps: [expect.any(String)] });
        expect(technology.asked()).toStrictEqual([]);
    });
});
