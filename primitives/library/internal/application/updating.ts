import type { Plan } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { aheadOf } from './clones.ts';
import type { Source, Sources } from './gateway/gateways.ts';
import { chosen, clonedOf } from './sources.ts';

const mostNamed = 50;

// value: what an update would take from a clone, each file by its path in the repository, as far as a plan names them.
async function takenFrom(
    sources: Sources,
    context: Context,
    one: Source & { clone: string },
): Promise<readonly string[]> {
    const { changed, commit } = await aheadOf(sources, context, one);
    if (commit === one.commit) {
        return [`Leave ${one.name} as it is, at ${short(commit)}, where ${one.clone} stands`];
    }
    const more = changed.length - mostNamed;
    return [
        `Move ${one.name} from ${short(one.commit)} to ${short(commit)}, where ${one.clone} stands: ${counted(changed.length)}`,
        ...changed.slice(0, mostNamed).map((file) => `Take @${one.name} ${file} as it is there`),
        ...(more > 0 ? [`Take ${String(more)} more`] : []),
    ];
}

function short(commit: string): string {
    return commit.slice(0, 12);
}

function counted(files: number): string {
    return files === 1 ? '1 file differs' : `${String(files)} files differ`;
}

// invariant: an update foretold fetches nothing: it names the files of a clone the owner keeps, which is read where it
// lies, and says of a copy that what changed is known only once it is fetched. It touches no machine.
export async function updating(
    sources: Sources,
    context: Context,
    name: string,
): Promise<Plan> {
    const steps: string[] = [];
    const writes: string[] = [];
    for (const one of await chosen(sources, context, name)) {
        const clone = clonedOf(one);
        writes.push(`sources.followed/${one.name}`);
        if (clone !== undefined) {
            steps.push(...(await takenFrom(sources, context, clone)));
            continue;
        }
        writes.push(`the copy of ${one.name}`);
        steps.push(
            `Fetch ${one.address}, and move ${one.name} from ${short(one.commit)} to the commit found there`,
            `Which files of ${one.name} change is not known: a plan fetches nothing`,
        );
    }
    return steps.length === 0
        ? { steps: ['Change nothing: this Mac follows no shared source'], writes }
        : { steps, writes };
}
