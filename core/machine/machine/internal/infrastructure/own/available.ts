import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Guest, Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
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

// invariant: preview and creation check the same source, guest minimum and host free space.
export async function capacityOf(
    context: Context,
    host: Making,
    order: Order,
    given: { readonly source: Guest; readonly opened: Hypervisor },
): Promise<number> {
    const { opened, source } = given;
    const locked = await host.locks?.(
        context,
        order.image,
        opened.nativeGuests === false ? undefined : 'create',
    );
    const requested =
        disk(order.name, locked === true ? macOS : '', source.disk, order.size.disk) || source.disk;
    const reason = await host.pressure?.(context, requested);
    if (reason !== undefined && reason !== '') {
        throw lowSpace.of(reason);
    }
    return requested;
}
