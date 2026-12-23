import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Hypervisor } from '../../contract/hypervisor.ts';

// value: the name a guest stands under now, a failure where the technology cannot tell it.
export async function bearerOf(
    opened: Pick<Hypervisor, 'bearer'>,
    { kept, name }: { readonly kept: string; readonly name: string },
    context: Context,
): Promise<string> {
    if (opened.bearer === undefined) {
        throw new Error('This hypervisor cannot tell where a guest went.');
    }
    return await opened.bearer(context, name, kept);
}
