import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Taken } from '../../application/sized.ts';

// value: what the guests of a hypervisor take, from its own list, which counts each: no folder is walked for it. The
// volume is the one its guests are kept on, asked only when one was counted.
export function takenBy(open: (context: Context) => Promise<Hypervisor>) {
    return async (context: Context): Promise<Taken> => {
        const opened = await open(context);
        const guests = await opened.guests(context);
        const sizes = new Map(
            guests.flatMap(({ name, taken }) => (taken === undefined ? [] : [[name, taken]])),
        );
        if (sizes.size === 0) {
            return { sizes };
        }
        const space = await opened.space?.(context).catch(() => undefined);
        return space === undefined ? { sizes } : { sizes, volume: space.device };
    };
}
