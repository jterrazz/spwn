import { byBytes } from '../../../../kernel/call/json.ts';
import { progressOf } from '../../../../kernel/call/progress.ts';
import { recordPart } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';

// value: the part of an update: the plugins it is of, each once, in the order of their bytes.
const partOf = (plugins: readonly string[]): string =>
    [...new Set(plugins)].toSorted(byBytes).join(',');

// value: the plugins a running update is of, told before it asks a manager anything.
export function tellChosen(context: Context, plugins: readonly string[]): void {
    if (plugins.length > 0) {
        progressOf(context).part?.(partOf(plugins));
    }
}

// invariant: the running operation and the line of the journal say the same part, the plugins that move, so a time is
// compared with its like. An update that moves nothing says none.
export function tellMoved(context: Context, plugins: readonly string[]): void {
    if (plugins.length > 0) {
        tellChosen(context, plugins);
        recordPart(context, 'plugins.update', partOf(plugins));
    }
}
