import { applies } from '../../../../extension/adapter.ts';
import type { Extension } from '../../../../extension/extension.ts';
import type { Role } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Gate } from './active.ts';

// value: whether some system would make an extension apply to a machine of that role.
function mayApply(part: Extension, role: Role): boolean {
    return (part.adapters ?? []).every(
        (one) =>
            one.optional === true ||
            one.by.some(({ on }) => on.role === undefined || on.role === role),
    );
}

// invariant: that an extension is absent from a machine is said only of a machine whose kind is known. Where its system
// is not, and one of the systems would make the extension apply, this throws why, and no answer says it is absent; the
// role alone, which is always known, is enough to rule one out.
export async function standsOn(
    gate: Gate,
    context: Context,
    part: Extension,
    machine: string,
): Promise<boolean> {
    if (part.adapters === undefined) {
        return true;
    }
    const facts = await gate.told(context, machine);
    if (applies(part, facts)) {
        return true;
    }
    if (facts.system === '' && mayApply(part, facts.role)) {
        throw new Error(
            `${machine} has not said which system it runs, and its record names none, so whether ${part.name} runs there is not known: start it, then ask again`,
        );
    }
    return false;
}
