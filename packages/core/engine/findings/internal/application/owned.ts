import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { admittedFor } from '../../../device/contract/presented.ts';
import { bad, found } from '../domain/rank.ts';
import type { Draft } from '../domain/rank.ts';

// value: what the engine finds wrong of itself, each under the name of what was read, with its way out: a book that lets
// no paired device in, a program replaced while it ran. Whoever reads it answers what it could not read as one more.
export type Owned = (
    context: Context,
) => Promise<readonly { readonly check: string; readonly repair: string; readonly says: string }[]>;

// invariant: each is one need of this Mac, said at this Mac alone: a Mac that asks over the link is told none.
export async function owned(context: Context, read: Owned | undefined): Promise<readonly Draft[]> {
    if (read === undefined || admittedFor(context) !== undefined) {
        return [];
    }
    const all = await read(context);
    return all.map((one) => ({ ...found(thisMac, one.check, one.says, one.repair), tone: bad }));
}
