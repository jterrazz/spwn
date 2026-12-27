import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Host } from './gateway/host.ts';

// invariant: a guest that is absent, unread or another under the name is not proved to be the one Spwn made.
export async function provedOn(
    host: Pick<Host, 'machines'> & Required<Pick<Host, 'proof'>>,
    context: Context,
    name: string,
): Promise<boolean> {
    const machines = await host.machines(context);
    const machine = machines.find((one) => one.id === name);
    const read = machine === undefined ? undefined : await host.proof(context, machine);
    return read?.proof === 'proved';
}
