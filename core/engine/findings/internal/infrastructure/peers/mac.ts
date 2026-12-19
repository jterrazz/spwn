import { ask as asking } from '../../../../../kernel/call/call.ts';
import type { Router } from '../../../../../kernel/call/call.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { ask, list } from '../../../../permissions/contract/permissions.ts';
import type { Mac as Gives, Permission } from '../../application/gateway/mac.ts';

// invariant: this Mac is asked through the permissions brick's contract alone, on the program's own list of calls.
export class Mac implements Gives {
    readonly #peers: Router;

    constructor(peers: Router) {
        this.#peers = peers;
    }

    async permissions(context: Context): Promise<readonly Permission[]> {
        const listed = await asking(context, this.#peers, list, {});
        return listed.permissions.map((one) => ({
            name: one.name,
            place: one.place,
            reason: one.reason,
            required: one.required,
            state: one.state,
        }));
    }

    async ask(context: Context, permission: string): Promise<string> {
        const asked = await asking(context, this.#peers, ask, { permission });
        return asked.says;
    }
}
