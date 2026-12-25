import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import type { Install } from '../../contract/documents.ts';
import { heldUnlessAbsent, inventoryOf } from './held.ts';
import type { Notice } from './planning.ts';
import { errorOf } from './reading.ts';
import type { Left } from './receipts.ts';

// invariant: a removal forgets what Spwn installed only once its manager can say what it holds. A receipt that cannot be
// read beside a manager that answers is a copy that is missing or no longer Spwn's; beside one that does not, nothing
// says so, and the record is all that knows whose copy it is. A manager taken off the machine holds nothing.
export async function mute(
    context: Context,
    machine: Machine,
    { plugin, way }: Install,
    stays: readonly Left[],
): Promise<Notice | undefined> {
    if (!stays.some((one) => one.why === 'unreadable')) {
        return undefined;
    }
    const answers = async () => {
        await inventoryOf(context, machine, way);
        return true;
    };
    const error = await heldUnlessAbsent(context, machine, way, answers)
        .then(() => undefined)
        .catch(errorOf);
    const why = failure(error)?.subject ?? error?.message;
    return why === undefined
        ? undefined
        : {
              plugin,
              says: `${plugin}: ${why}. Nothing of it is removed, and Spwn keeps its record: remove it again once ${way} answers`,
          };
}
