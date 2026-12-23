import type { Marked, Plan } from '../../../../kernel/call/meta.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Listing } from '../../contract/device.ts';
import { unattended } from '../../contract/modes.ts';
import { named } from '../domain/key.ts';
import type { Crypto } from '../domain/key.ts';
import { seenOf } from './shown.ts';
import type { Given } from './trust.ts';

// value: the host a link would reach, or the refusal it would meet before anything is asked.
export async function linkable(
    given: Given,
    context: Context,
    name: string,
    listed: () => Promise<Listing>,
): Promise<string> {
    if (isWithheld(context)) {
        throw unattended.of('devices.link');
    }
    named(name);
    return await given.routes.aimed(context, name, await listed());
}

// value: what a link is about: the host it would reach.
export function linkSeen(crypto: Crypto, name: string, target: string): Marked {
    return seenOf(crypto, name, `the other Mac is ${target}`);
}

// invariant: the plan of a link says the host it would reach and what it would keep, and reaches nothing.
export function linkPlan(crypto: Crypto, name: string, target: string): Plan {
    return {
        seen: linkSeen(crypto, name, target).seen,
        steps: [
            `connect to ${target} over SSH and ask the Spwn there which build it is`,
            `remember ${name} here as the way to ${target}, only if it answers`,
            'it lets no device into either Mac',
        ],
        writes: [`the address of ${name}`],
    };
}

// invariant: a link asks once, naming the host, which its words do not say: this Mac keeps it. A script is told the
// command that accepts it.
export function linkAsked(crypto: Crypto, name: string, target: string): Marked {
    const { now, seen } = linkSeen(crypto, name, target);
    return { now: `${now}. In a script: ${program} devices link ${name} --yes`, seen };
}
