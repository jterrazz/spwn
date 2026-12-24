import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { sweeper } from '../domain/leftovers.ts';
import { noted } from './carried.ts';
import type { Reached } from './carried.ts';

// value: how long a machine has to take away what a cut copy left in it, past the seconds it waits for one still at
// work there.
const most = 10_000;

function unswept(machine: string, path: string | undefined): string {
    return path === undefined
        ? `the archive it was read from may remain in ${machine}, a file \`spwn-copy.*\` of its temporary folder, which the next copy of a folder there removes`
        : `a part of it may remain beside ${machine}:${path}, in a folder whose name starts with \`.spwn-copy.\`, which the next copy there removes`;
}

// invariant: what a copy cut left in a machine is taken away at once, by the shell it was cut in and out of the context
// that was cancelled, and what stays, or may, is said after the failure, which is always the one the copy ended with.
export async function tidied(
    context: Context,
    { own, shell }: Reached,
    { machine, path }: { readonly machine: string; readonly path?: string },
    error: unknown,
): Promise<unknown> {
    const bounded = { signal: AbortSignal.timeout(most), values: context.values };
    const at = path === undefined ? [] : [path];
    let told: readonly string[] = [unswept(machine, path)];
    try {
        const said = await shell.run(bounded, ['sh', '-c', sweeper, 'sh', own, ...at]);
        told = said.exit === 0 ? noted(said) : told;
    } catch {
        told = [unswept(machine, path)];
    }
    return told.length === 0 ? error : (held(error)?.adding(told.join('; ')) ?? error);
}
