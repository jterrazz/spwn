import { progressingOn } from '../../../../../kernel/call/progress.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { nameHeld, noRoom, occupied, running } from '../../../contract/modes.ts';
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
} from '../__setup__/images.ts';

const context = background();
const fetched = '2026-10-01T09:00:00Z';
const names = ['macos', 'dev'] as const;
const gigabyte = 1_000_000_000;

// value: an engine over the same guests and the same memory as the one before it.
function engine(technology: Technology, shelf: ReturnType<typeof inProcess>) {
    const [images, built] = builder(technology, shelf, new Map([[devFile, from(base)]]));
    return {
        ask: async (name: string, asked: Context = context) =>
            await (name === 'macos'
                ? images.update(asked, { image: name })
                : images.build(asked, { machinefile: devFile })),
        built,
        images,
    };
}

// value: an image Spwn made at another digest, whole and stopped, beside a neighbor, on a Mac with that much space.
async function held(name: string, free: number | undefined = 500) {
    const technology = new Technology({ disk: 12, identity: 'other', name: 'neighbor' })
        .registry(older, 'macos')
        .registry(pinned, 'macos');
    Object.assign(technology, {
        space: async () =>
            await Promise.resolve(
                free === undefined ? undefined : { device: '/dev/disk3s5', free: free * gigabyte },
            ),
    });
    const shelf = inProcess();
    await technology.fetch(context, name, older);
    const guest = await technology.identity(context, name);
    const recipe = name === 'dev' ? { machinefile: devFile, system: 'macos' as const } : {};
    plant(shelf, { fetched, guest, name, source: older, ...recipe });
    const before = await shelf.all(context);
    return { ...engine(technology, shelf), before, guest, shelf, technology };
}

async function listed(technology: Technology): Promise<readonly string[]> {
    const guests = await technology.guests();
    return guests.map((one: Guest) => one.name);
}

describe('swap', () => {
    test.each(names)('%s is replaced only once its new copy is whole', async (name) => {
        // Given - the image held at another digest
        const { ask, guest, shelf, technology } = await held(name);
        const before = technology.asked().length;
        const steps: string[] = [];
        const told = progressingOn(context, {
            measure: () => undefined,
            step: (step) => {
                steps.push(step);
            },
        });

        // When - it is asked for again
        const done = await code(ask(name, told));

        // Then - the old disk goes after the new one is made, and one image is left under one record
        const acts = technology.asked().slice(before);
        const [kept] = await bookOn(shelf).get(context, name);
        const rows = await shelf.all(context);
        expect([
            done,
            acts.slice(-2),
            await listed(technology),
            rows.length,
            kept?.guest === (await technology.identity(context, name)),
            kept?.guest === guest,
            kept?.fetched,
            steps[0],
            steps.at(-1),
        ]).toStrictEqual([
            '',
            [`delete ${name}`, `rename next-${name} ${name}`],
            [name, 'neighbor'].toSorted(),
            1,
            true,
            false,
            '2026-11-30T09:00:00Z',
            `check room for ${name}: up to 50 GB beside the old one, 500 GB free`,
            `replace ${name}`,
        ]);
    });

    test.each(
        names.flatMap((name) => ['cancel', 'no space', 'clone'].map((fault) => ({ fault, name }))),
    )('$name is as it was after $fault, and the next request replaces it', async (given) => {
        // Given - a new copy that cannot be made
        const { fault, name } = given;
        const { ask, before, guest, shelf, technology } = await held(name);
        const [asked, cancel] = withCancel(context);
        const fetch = technology.fetch.bind(technology);
        technology.fetch = async () => {
            if (fault === 'cancel') {
                cancel();
            }
            return await Promise.reject(new Error(fault));
        };

        // When - it is asked for, then asked for again once the cause is gone
        const failed = await code(ask(name, asked));
        const left = [
            await shelf.all(context),
            await technology.identity(context, name),
            await listed(technology),
        ];
        technology.fetch = fetch;
        const again = await code(ask(name));

        // Then - nothing of the attempt was left
        expect([failed === '', left, again]).toStrictEqual([
            false,
            [before, guest, [name, 'neighbor'].toSorted()],
            '',
        ]);
    });

    test.each(names.flatMap((name) => [49, 50].map((free) => ({ free, name }))))(
        '$name with $free GB free is judged before anything is fetched',
        async ({ free, name }) => {
            // Given - a new copy that may take 50 GB
            const { ask, shelf, technology } = await held(name, free);
            const asked = technology.asked().length;

            // When - it is asked for
            const message = await ask(name).then(() => '', String);
            const [kept] = await bookOn(shelf).get(context, name);

            // Then - without the room nothing was asked, and the refusal says both sizes and the other choice
            const untouched = technology.asked().length === asked;
            expect([
                message.includes(noRoom.code),
                message.includes('50 GB') && message.includes('49 GB'),
                untouched,
                kept?.source === older,
                noRoom.repair.includes('spwn images delete'),
            ]).toStrictEqual(
                free === 49 ? [true, true, true, true, true] : [false, false, false, false, true],
            );
        },
    );

    test('space that cannot be read is said and holds nothing back', async () => {
        // Given - a disk that answers no size
        const { ask, technology } = await held('macos');
        Object.assign(technology, {
            space: async () => {
                await Promise.resolve();
            },
        });
        const steps: string[] = [];

        // When - the image is updated
        const told = {
            measure: () => undefined,
            step: (step: string) => {
                steps.push(step);
            },
        };
        const done = await code(ask('macos', progressingOn(context, told)));

        // Then - it went on, saying so
        expect([done, steps[0]?.endsWith('free space unread')]).toStrictEqual(['', true]);
    });

    test.each(names)('%s that runs is never replaced', async (name) => {
        // Given - the image's own guest started by hand
        const { ask, before, shelf, technology } = await held(name);
        await technology.boot(context, name, []);

        // When - it is asked for
        const refused = await code(ask(name));

        // Then - it still runs and nothing was made
        expect([refused, technology.where(name), await shelf.all(context)]).toStrictEqual([
            running.code,
            'behind',
            before,
        ]);
    });

    test.each(names)('a guest put by hand in the place of %s is never replaced', async (name) => {
        // Given - the image deleted with Tart, and another guest made under its name
        const { ask, images, technology } = await held(name);
        await technology.delete(context, name);
        await technology.create(context, name, 'neighbor');
        const byHand = await technology.identity(context, name);

        // When - the images are listed, then this one is asked for twice
        await images.list(context, {});
        const refused = [await code(ask(name)), await code(ask(name))];

        // Then - only the delete the owner types removes it
        expect([refused, await technology.identity(context, name)]).toStrictEqual([
            [occupied.code, occupied.code],
            byHand,
        ]);
        const deleted = await images.delete(context, { image: name });
        expect([deleted, await code(ask(name))]).toStrictEqual([{ name }, '']);
    });

    test.each(['a guest made by hand', 'a machine', 'another image'])(
        '%s under the name of the copy is left whole',
        async (who) => {
            // Given - next-dev held by something else
            const { ask, before, built, shelf, technology } = await held('dev');
            await technology.create(context, 'next-dev', 'neighbor');
            if (who === 'a machine') {
                built.machines.add('next-dev');
            }
            if (who === 'another image') {
                plant(shelf, { fetched, machinefile: devFile, name: 'next-dev', source: base });
            }
            const identity = await technology.identity(context, 'next-dev');
            const asked = technology.asked().length;

            // When - dev is built again
            const refused = await code(ask('dev'));
            const rows = await shelf.all(context);

            // Then - nothing was made or removed
            expect([
                refused,
                await technology.identity(context, 'next-dev'),
                technology.asked().length === asked,
                rows.some((row) => row.key === before[0]?.key),
            ]).toStrictEqual([nameHeld.code, identity, true, true]);
        },
    );

    test('a guest an interrupted build left beside a whole image is cleared by the next build', async () => {
        // Given - dev whole, and the guest its last build ran in still running
        const { ask, built, technology } = await held('dev');
        await technology.create(context, devGuest, 'neighbor');
        await technology.boot(context, devGuest, []);
        built.made.set(devGuest, base);
        built.proved.set(devGuest, await technology.identity(context, devGuest));

        // When - dev is built again
        const done = await code(ask('dev'));

        // Then - nothing told the owner to delete dev for it
        expect([done, await listed(technology), [...built.made.keys()]]).toStrictEqual([
            '',
            ['dev', 'neighbor'],
            [],
        ]);
    });

    test('a guest whose name is the build guest in another case keeps it', async () => {
        // Given - no image, and a guest a case-blind disk holds in the same folder
        const technology = new Technology({ name: 'BUILD-dev' });
        const { ask } = engine(technology, inProcess());

        // When - dev is built
        const refused = await code(ask('dev'));

        // Then - it is refused before anything is asked
        expect([refused, technology.asked()]).toStrictEqual([nameHeld.code, []]);
    });
});
