import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import { lowSpace } from '../../../contract/modes.ts';
import { disk, macOS } from '../../domain/machine.ts';
import type { Order } from '../../domain/machine.ts';
import { free, holding, unheld } from '../../domain/name.ts';
import type { Making } from './create.ts';

// invariant: a preview and a claim see the same reservations, including records without
// a disk and disks without a record. The claim always checks again under the names lock.
export async function available(
    context: Context,
    host: Making,
    guests: readonly Guest[],
    order: Order,
): Promise<string> {
    const [records] = await host.book.list(context);
    const held = records.map((row) => row.document);
    unheld(held, order.name, '');
    return free(
        order.id,
        holding(
            held,
            guests.map((guest) => guest.name),
        ),
    );
}

// invariant: the disk asked is judged by one floor, the image's and the one of the system a machine made from it runs,
// before the image is fetched and after, so a refusal names the least that is taken.
export async function diskOf(
    context: Context,
    host: Making,
    order: Order,
    has: number,
): Promise<number> {
    const locked = await host.locks?.(context, order.image);
    return disk(order.name, locked === true ? macOS : '', has, order.size.disk);
}

// invariant: preview and creation check the same source, guest minimum and host free space.
export async function capacityOf(
    context: Context,
    host: Making,
    order: Order,
    given: { readonly source: Guest },
): Promise<number> {
    const { source } = given;
    const requested = (await diskOf(context, host, order, source.disk)) || source.disk;
    const reason = await host.pressure?.(context, requested);
    if (reason !== undefined && reason !== '') {
        throw lowSpace.of(reason);
    }
    return requested;
}
