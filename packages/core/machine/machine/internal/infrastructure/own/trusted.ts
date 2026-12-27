import type { Admin } from '../../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { provedOn } from '../../application/proved.ts';
import { rooted } from './boot.ts';
import type { Host } from './host.ts';
import { markable } from './mark.ts';

// value: what the engine asks of a guest it is to trust: whether a build may mark it as its own, whether it is proved to be
// the one Spwn made, and one step run in it as root, through the one port of root.
export function trustedOn(host: Host): {
    readonly markable: (context: Context, name: string, clears: boolean) => Promise<void>;
    readonly proved: (context: Context, name: string) => Promise<boolean>;
    readonly rooted: (context: Context, name: string, step: Admin) => Promise<void>;
} {
    return {
        markable: async (context, name, clears) => {
            await markable(context, host, await host.open(context), { clears, name });
        },
        proved: async (context, name) => await provedOn(host, context, name),
        rooted: async (context, name, step) => {
            await rooted(context, host, { name, opened: await host.open(context) }, [step]);
        },
    };
}
