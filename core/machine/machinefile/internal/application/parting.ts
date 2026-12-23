import { byBytes } from '../../../../kernel/call/json.ts';
import { progressOf } from '../../../../kernel/call/progress.ts';
import { recordPart } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { phaseOf } from '../domain/machinefile.ts';
import { flat } from './planning.ts';
import type { Keyed } from './planning.ts';

// value: what an apply is asked: the rows it takes alone, whether it takes back, and its phase.
type Asked = {
    readonly only: null | string;
    readonly phase: string;
    readonly remove: string;
};

// value: the word of an apply of every row, which is the name of no item and of no key.
const every = 'whole';

// value: how much of a Machinefile an apply does: the whole, or the items its steps are about, a key standing for the
// steps of it that name none. An apply that takes back, or of another phase, is neither and says nothing.
function partOf(asked: Asked, keys: readonly Keyed[]): string | undefined {
    if (asked.remove === 'true' || phaseOf(asked.phase) !== 'apply') {
        return undefined;
    }
    if (asked.only === null) {
        return every;
    }
    const about = flat(keys).map(({ key, step }) => (step.about() === '' ? key : step.about()));
    return [...new Set(about)].toSorted(byBytes).join(',');
}

// invariant: the running operation and the line of the journal say the same part, so a time is compared with its like.
export function tellPart(context: Context, asked: Asked, keys: readonly Keyed[]): void {
    const part = partOf(asked, keys);
    if (part !== undefined) {
        recordPart(context, 'machinefile.apply', part);
        progressOf(context).part?.(part);
    }
}
