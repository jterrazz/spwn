import { historyOf, remember } from '../../../../extension/bind.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { share, shares } from '../../contract/documents.ts';

// invariant: following a file whose whole chain is shared at verified commits is the word that lets the night apply it,
// kept beside the association and never inside it, so an older engine still reads what the machine follows. Following
// any other file, or none, takes the word back.
export async function allow(
    context: Context,
    machine: Machine,
    file: string,
    sources: readonly string[],
): Promise<void> {
    const kept = await historyOf(share, context, machine, shares);
    if (sources.length > 0 || (kept.at(-1)?.sources ?? []).length > 0) {
        await remember(context, machine, shares, { file, sources });
    }
}

// invariant: the word holds for the file it was given for and the sources its chain had then: a source that joined the
// chain since was never allowed.
export async function allowed(
    context: Context,
    machine: Machine,
    file: string,
    sources: readonly string[],
): Promise<boolean> {
    const kept = await historyOf(share, context, machine, shares);
    const last = kept.at(-1);
    return last?.file === file && sources.every((source) => last.sources.includes(source));
}
