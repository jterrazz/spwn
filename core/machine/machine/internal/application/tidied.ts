import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { cancelledCopy, unknownCopy } from '../../contract/cancelled.ts';
import { sweeper } from '../domain/leftovers.ts';
import { forgotten, noted } from './carried.ts';
import type { Reached } from './carried.ts';
import type { Said } from './gateway/guest.ts';

// value: how long a machine has to take away what a cut copy left in it, past the seconds it waits for one still at
// work there.
const most = 10_000;

function unswept(machine: string, id: string, path: string | undefined): string {
    return path === undefined
        ? `the archive it was read from may remain in ${machine}, a folder \`spwn-copy.${id}\` of its temporary folder, which the next copy of a folder there removes`
        : `a part of it may remain beside ${machine}:${path}, in a folder \`.spwn-copy.${id}\`, which the next copy there removes, after it puts back what was there if its name is gone`;
}

// value: what a copy left in a machine taken away by the machine itself, one still at work there asked to stop first,
// out of the context that was cancelled: what is said of it, and what the machine answered when it did it.
export async function swept(
    context: Context,
    { mark, shell }: Reached,
    { machine, path }: { readonly machine: string; readonly path?: string },
): Promise<{ readonly notes: readonly string[]; readonly said?: Said }> {
    const bounded = { signal: AbortSignal.timeout(most), values: context.values };
    const at = path === undefined ? [] : [path];
    try {
        const said = await shell.run(bounded, ['sh', '-c', sweeper, 'sh', mark.id, ...at]);
        if (said.exit === 0) {
            return { notes: noted(said), said };
        }
    } catch {
        return { notes: [unswept(machine, mark.id, path)] };
    }
    return { notes: [unswept(machine, mark.id, path)] };
}

// invariant: what a copy cut left in a machine is taken away at once, by the shell it was cut in and out of the context
// that was cancelled, and what stays, or may, is said after the failure, which is the one the copy ended with, or that it
// was cancelled when it was. A write whose machine answers nothing more, not even that sweep, may have taken its place,
// so its cancel is told as unknown.
export async function tidied(
    context: Context,
    reached: Reached,
    to: { readonly machine: string; readonly path?: string },
    error: unknown,
): Promise<unknown> {
    const { notes, said } = await swept(context, reached, to);
    if (said !== undefined) {
        await forgotten(context, reached.mark, said);
    }
    const mode = said === undefined && to.path !== undefined ? unknownCopy : cancelledCopy;
    const first = context.signal.aborted ? mode.of('') : error;
    return notes.length === 0 ? first : (held(first)?.adding(notes.join('; ')) ?? first);
}
