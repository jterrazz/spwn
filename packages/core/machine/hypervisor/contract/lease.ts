import type { Context } from '../../../kernel/confirmation/context.ts';
import { anImage } from './hypervisor.ts';
import type { Hypervisor } from './hypervisor.ts';

// value: where a machine of the fleet runs behind its Mac, as its hypervisor leased it: the lease of a name that is an
// image's own, opened only for such a name, and none for any other name or for a hypervisor that cannot say.
export async function leaseOf(
    open: (context: Context) => Promise<Hypervisor>,
    context: Context,
    name: string,
): Promise<string> {
    if (!anImage(name)) {
        return '';
    }
    return await open(context)
        .then(async (opened) => await opened.leased(context, name))
        .catch(() => '');
}
