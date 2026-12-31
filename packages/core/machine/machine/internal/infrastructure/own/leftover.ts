import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Shelf } from '../../../../../kernel/record/record.ts';
import { identityOf, provedBy } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { folded } from '../../domain/name.ts';
import { creationIn, inventory } from './record.ts';

// invariant: a stopped throwaway earns a review only while its original disk and record agree.
export async function leftover(
    shelf: Shelf,
    context: Context,
    id: string,
    open: (context: Context) => Promise<Hypervisor>,
) {
    const rows = await inventory(shelf, context);
    const row = rows.find((one) => one.id === id);
    if (
        row?.ephemeral !== true ||
        row.completed === undefined ||
        row.guest === undefined ||
        rows.some((one) => folded(one.image) === id)
    ) {
        return;
    }
    const opened = await open(context);
    const all = await opened.guests(context);
    const guests = all.filter((one) => folded(one.name) === id);
    const [guest] = guests;
    if (
        guests.length !== 1 ||
        guest?.name !== id ||
        guest.running ||
        !(guest.disk > 0) ||
        provedBy(row.guest, await identityOf(opened, context, id)) !== 'same'
    ) {
        return;
    }
    return { origin: row.image, disk: guest.disk, creation: creationIn(row) };
}
