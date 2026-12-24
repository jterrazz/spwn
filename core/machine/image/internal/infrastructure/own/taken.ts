import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Taken } from '../../application/sized.ts';

// value: what the guests of a hypervisor take, from its own list, which counts each: no folder is walked for it. That
// list counts in whole gigabytes, cut, so the disk of each one counted is asked what it takes, and the larger is said. The
// volume is the one its guests are kept on, asked only when one was counted.
export function takenBy(open: (context: Context) => Promise<Hypervisor>) {
    return async (context: Context): Promise<Taken> => {
        const opened = await open(context);
        const guests = await opened.guests(context);
        const sizes = new Map<string, number>();
        for (const { name, taken } of guests) {
            if (taken !== undefined) {
                sizes.set(name, Math.max(taken, (await opened.takes?.(context, name)) ?? 0));
            }
        }
        if (sizes.size === 0) {
            return { sizes };
        }
        const space = await opened.space?.(context).catch(() => undefined);
        return space === undefined ? { sizes } : { sizes, volume: space.device };
    };
}
