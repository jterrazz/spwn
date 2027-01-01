import type { Plan } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Sources } from './gateway/gateways.ts';
import { chosen } from './sources.ts';

// invariant: an update foretold fetches nothing: it says of a copy that what changed is known only once it is fetched.
// It touches no machine.
export async function updating(sources: Sources, context: Context, name: string): Promise<Plan> {
    const steps: string[] = [];
    const writes: string[] = [];
    for (const one of await chosen(sources, context, name)) {
        writes.push(`sources.followed/${one.name}`, `the copy of ${one.name}`);
        steps.push(
            `Fetch ${one.address}, and move ${one.name} from ${one.commit.slice(0, 12)} to the commit found there`,
            `Which files of ${one.name} change is not known: a plan fetches nothing`,
        );
    }
    return steps.length === 0
        ? { steps: ['Change nothing: this Mac follows no source at an address'], writes }
        : { steps, writes };
}
