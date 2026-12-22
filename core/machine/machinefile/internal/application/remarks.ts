import type { Key } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';

type Asked = { readonly context: Context; readonly machine: Machine; readonly owner: Key };

// value: what a key says beside its steps to the person who reads them; a run nobody watches asks nothing.
export async function remarked(
    { context, machine, owner }: Asked,
    wanted: string,
): Promise<{ readonly notices?: readonly string[] }> {
    const says =
        owner.notices === undefined || isWithheld(context)
            ? []
            : await owner.notices(context, machine, wanted);
    return says.length === 0 ? {} : { notices: [...says] };
}
