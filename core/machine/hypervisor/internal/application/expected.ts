import type { Context } from '../../../../kernel/confirmation/context.ts';
import { current } from '../../contract/hypervisor.ts';
import type { Guest, Hypervisor } from '../../contract/hypervisor.ts';

export class ChangedError extends Error {
    constructor(name: string) {
        super(`The guest at ${name} could not be verified.`);
        this.name = 'ChangedError';
    }
}

export type Target = { readonly name: string; readonly expected: string | undefined };

// invariant: no failed read, duplicate spelling or cancellation can stand in for proof.
export async function checked(
    opened: Pick<Hypervisor, 'guests' | 'identity'>,
    context: Context,
    target: Target,
    running?: boolean,
): Promise<Guest | undefined> {
    const { name, expected } = target;
    if (expected === undefined) {
        return undefined;
    }
    const guest = await current(opened, context, name, expected).catch(() => undefined);
    if (!guest || (running !== undefined && guest.running !== running) || context.signal.aborted) {
        throw new ChangedError(name);
    }
    return guest;
}
