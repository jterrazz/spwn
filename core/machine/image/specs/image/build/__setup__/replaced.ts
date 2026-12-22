import { background, withMaintenance } from '../../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import { fake } from '../../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { reclaimable } from '../../../../composition.ts';
import {
    base,
    builder,
    clock,
    devFile,
    from,
    older,
    pinned,
    plant,
} from '../../__setup__/images.ts';

const context = background();
const gigabyte = 1_000_000_000;

// value: when the images these proofs hold were fetched.
export const fetchedAt = '2026-10-01T09:00:00Z';

// value: the two kinds of image an update replaces: one this build pins, and one built from a Machinefile.
export const names = ['macos', 'dev'] as const;

// value: an engine over the same guests and the same memory as the one before it, and what it settles as it opens.
export function engine(technology: Technology, shelf: ReturnType<typeof inProcess>) {
    const [images, built] = builder(technology, shelf, new Map([[devFile, from(base)]]));
    const disks = reclaimable({
        builds: built.builds(),
        clock,
        open: async () => await Promise.resolve(fake(technology)),
        recipes: undefined,
        shelf,
    });
    return {
        ask: async (name: string, asked: Context = context) =>
            await (name === 'macos'
                ? images.update(asked, { image: name })
                : images.build(asked, { machinefile: devFile })),
        built,
        images,
        left: async () => await disks.left(context),
        night: async () => {
            const taken = await disks.candidates(context);
            for (const one of taken) {
                await disks.free(context, one).catch(() => undefined);
            }
            return taken.filter((one) => one.guest !== '').map((one) => one.name);
        },
        opens: async () =>
            await disks.settle(
                withMaintenance(context, () => () => undefined),
                () => undefined,
            ),
    };
}

// value: an image Spwn made at another digest, whole and stopped, beside a neighbor, on a Mac with that much space.
export async function held(name: string, free: number | undefined = 500) {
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
    plant(shelf, { fetched: fetchedAt, guest, name, source: older, ...recipe });
    const before = await shelf.all(context);
    return { ...engine(technology, shelf), before, guest, shelf, technology };
}

export async function listed(technology: Technology): Promise<readonly string[]> {
    const guests = await technology.guests();
    return guests.map((one) => one.name);
}
