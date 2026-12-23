import type { Admin } from '../../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { provedOn } from '../../application/proved.ts';
import { rooted } from './boot.ts';
import type { Host } from './host.ts';

// value: what a machine is asked before a secret goes to it: whether its guest is proved to be the one Spwn made, and one
// step run in it as root, through the one port of root.
export function trustedOn(host: Host): {
    readonly proved: (context: Context, name: string) => Promise<boolean>;
    readonly rooted: (context: Context, name: string, step: Admin) => Promise<void>;
} {
    return {
        proved: async (context, name) => await provedOn(host, context, name),
        rooted: async (context, name, step) => {
            await rooted(context, host, { name, opened: await host.open(context) }, [step]);
        },
    };
}
