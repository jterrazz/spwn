import type { Ran } from '../../../../extension/machine.ts';
import { managerOutput } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { lastSaid } from '../../../../kernel/secret/said.ts';
import { spokenBy } from '../domain/handed.ts';
import type { Act } from './planning.ts';

// invariant: a script that failed says why in its own words, the end of its errors (`lastSaid`), in the failure and in
// the journal; what it printed on its output, its body and what it ran with are told in neither. A script that wrote
// nothing there is told by its exit alone.
export function heard(context: Context, act: Act, ran: Ran): Ran {
    const said =
        ran.exit === 0 || !act.step.unknown()[1]
            ? ''
            : lastSaid(ran.errors ?? '', spokenBy(act.step).join('\n'));
    if (said === '') {
        return ran;
    }
    managerOutput(context, { output: said });
    throw new Error(`exit ${String(ran.exit)}: ${said}`);
}
