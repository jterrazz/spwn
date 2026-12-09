import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Unnamed } from '../../../../kernel/record/forgotten.ts';
import type { Device } from '../../../device/composition.ts';
import { unknown as unknownDevice } from '../../../device/contract/modes.ts';
import type { Findings } from '../../../findings/composition.ts';
import {
    carried as findingsCarried,
    unnamed as findingsUnnamed,
} from '../../../findings/composition.ts';
import { carried as vaultCarried, unnamed as vaultUnnamed } from '../../../vault/composition.ts';
import { homedOf } from './handle.ts';
import type { Account } from './handle.ts';
import type { composeNotices } from './notices.ts';
import type { Deliver, Reach } from './spaces.ts';
import { carried as switchesCarried } from './switches.ts';

// value: the bricks the engine composes after the parts it holds, which what the spaces are handed reads once they
// stand: the devices, the needs and the notices.
export type Late = {
    devices?: Device;
    needs?: Findings;
    notices?: ReturnType<typeof composeNotices>;
};

// value: the stores of the engine whose documents name machines inside them, each with what it takes out of a row
// once a machine is deleted: the clears of the needs and the grants of the vault (FORGET-NAMED-DOCS).
export const unnamings: readonly Unnamed[] = [findingsUnnamed, vaultUnnamed];

export function ready<T>(brick: T | undefined): T {
    if (brick === undefined) {
        throw new TypeError('a brick of the engine is asked before the engine composed it');
    }
    return brick;
}

// invariant: a paired Mac is one this Mac's book holds under the name; a name the book does not hold is no paired
// Mac, and any other failure of the book is said.
async function pairedOf(devices: Device, context: Context, name: string): Promise<boolean> {
    try {
        await devices.named(context, name);
        return true;
    } catch (error) {
        if (from(error).mode.code === unknownDevice.code) {
            return false;
        }
        throw error;
    }
}

// value: what the machines of a space are composed on, beside the shelf and the pages the parts give: the carries of
// the engine's own stores that name a machine, the vault's delivery, the one clock, this Mac's device key, the book of
// paired Macs, and the notices, each read once the engine composed it. A machine renamed follows no file outside the
// memory yet: the uses of the terminals are T5-CLI's.
export function reachOf(
    home: Account | undefined,
    clock: { readonly now: () => Date },
    deliver: Deliver,
    late: Late,
): Omit<Reach, 'forget' | 'pages' | 'shelf'> {
    return {
        carries: [switchesCarried, findingsCarried, vaultCarried],
        deliver,
        follow: async () => {
            await Promise.resolve();
        },
        homed: homedOf(home),
        now: () => clock.now(),
        own: async (context) => await ready(late.devices).own(context),
        paired: async (context, name) => await pairedOf(ready(late.devices), context, name),
        sign: async (context, message) => await ready(late.devices).sign(context, message),
        tell: (title, body) => {
            late.notices?.tell(title, body);
        },
    };
}
