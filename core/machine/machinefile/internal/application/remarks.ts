import type { Key } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';

type Asked = { readonly context: Context; readonly machine: Machine; readonly owner: Key };

// value: what a key says beside its steps: how it reads what one left, and what it notices for the person who reads them;
// with no step, or in a run nobody watches, it is asked for nothing to notice.
export async function remarked(
    { context, machine, owner }: Asked,
    wanted: string,
    steps: readonly Step[],
): Promise<{ readonly left?: Key['left']; readonly notices?: readonly string[] }> {
    const says =
        owner.notices === undefined || steps.length === 0 || isWithheld(context)
            ? []
            : await owner.notices(context, machine, wanted);
    return { left: owner.left, ...(says.length === 0 ? {} : { notices: [...says] }) };
}
