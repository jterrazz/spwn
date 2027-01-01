import { calledBy } from '../../../../../kernel/call/caller.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Host } from './host.ts';

// invariant: what refuses the boot of a machine to another machine, a lockdown that runs as root first, refuses it
// before anything of it is stopped or written. A start the owner or a paired Mac asks is judged as it boots.
export async function allowed(
    host: Pick<Host, 'bootOf'>,
    context: Context,
    id: string,
): Promise<void> {
    if (calledBy(context) !== undefined) {
        await host.bootOf(context, id);
    }
}
