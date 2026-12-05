import { isPlanning } from '../../../../kernel/call/call.ts';
import type { Handler, Plan } from '../../../../kernel/call/call.ts';
import { isGiven, needed } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Log } from './gateway/log.ts';
import type { Process } from './gateway/process.ts';

// value: what an end of the engine reads: the process, which says the operations that run, and the log it writes.
export type Ending = { readonly log: Log; readonly process: Process };

// value: the step of an end that cancels the operations that run, naming each; empty when none runs.
function cancelling(ending: Ending): string {
    const running = ending.process.running?.() ?? [];
    return running.length === 0
        ? ''
        : `cancel the operations that run now, each told it was interrupted: ${running.join(', ')}`;
}

// invariant: the plan of an end is its steps, the cancel of the operations that run first when any runs, with the one
// file it writes, the log of the engine.
export function written(steps: readonly string[], ending: Ending): Plan {
    const file = ending.log.file();
    const cancels = cancelling(ending);
    return {
        steps: cancels === '' ? steps : [cancels, ...steps],
        writes: file === '' ? [] : [file],
    };
}

// value: what a restart, the one end that asks no word otherwise, says it does when it asks one.
const restarts = 'Spwn starts again in the same process, and the machines that run keep running';

// invariant: an end asked while operations run asks its word first, a restart too, which asks none otherwise, and its
// question names each operation it cancels; confirmed, it ends as asked, and the engine cancels them (plan amendments
// 162, "quitting asks first", and 170).
export function asksFirst(handler: Handler, ending: Ending): Handler {
    const named = (context: Context): string => (isPlanning(context) ? '' : cancelling(ending));
    return {
        invoke: async (context, raw, each) => {
            const cancels = named(context);
            try {
                if (cancels !== '' && !isGiven(context) && !handler.meta().confirms) {
                    throw needed.of(restarts);
                }
                return await handler.invoke(context, raw, each);
            } catch (error) {
                const failure = from(error);
                throw cancels !== '' && failure.mode.code === needed.code
                    ? needed.of(`${failure.subject}; ${cancels}`)
                    : error;
            }
        },
        meta: () => handler.meta(),
    };
}
