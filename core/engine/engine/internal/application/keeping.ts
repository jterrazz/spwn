import { keepRunning } from '../../../../extension/extension.ts';
import type { Extension } from '../../../../extension/extension.ts';
import type { Upheld } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Found } from '../../../findings/composition.ts';
import type { settling } from './settling.ts';
import type { Upholding } from './spaces.ts';
import type { Switches } from './switches.ts';

type Asks = (context: Context, machine: string) => Promise<boolean>;
type Tell = (said: string) => void;
type First = ReturnType<typeof settling>;

// value: a machine nothing keeps running, as This Mac is and as every machine of a space that keeps none.
export const unkept: Omit<Upheld, 'asked'> = { next: '', runs: true, why: '', word: '' };

// invariant: a machine is kept by a switch of its own or by the file it follows, never by a choice made for every
// machine: only what its owner said of that one machine starts it with nobody watching.
export function keptBy(switches: Switches, name: string): Asks {
    return async (context, machine) =>
        (await switches.turnedOn(context, machine, name)) &&
        ((await switches.turnedHere(context, machine, name)) ||
            (await switches.fileNaming(context, machine, name)) !== '');
}

// value: the machines kept running, as the beats and the needs reach them: a look at them, and what one that is stopped
// needs of its owner; none where no part keeps any, or no space can.
export type Keeping = {
    readonly down: (context: Context, machine: string) => Promise<readonly Found[]>;
    readonly tick: (context: Context, tell: Tell) => Promise<void>;
};

// invariant: only a part that declares the grant keeps a machine running. A switch or a file that cannot be read keeps
// none: a machine is never started on a doubt.
export function keepingOf(
    parts: readonly Extension[],
    switches: Switches,
    upholding: () => undefined | Upholding,
): Keeping | undefined {
    const keepers = parts.filter((part) => (part.grants ?? []).includes(keepRunning));
    if (keepers.length === 0) {
        return undefined;
    }
    const asks: Asks = async (context, machine) => {
        for (const { name } of keepers) {
            if (await keptBy(switches, name)(context, machine).catch(() => false)) {
                return true;
            }
        }
        return false;
    };
    return {
        down: async (context, machine) =>
            (await asks(context, machine))
                ? ((await upholding()?.down(context, machine)) ?? [])
                : [],
        tick: async (context, tell) => {
            await upholding()?.tick(context, asks, tell);
        },
    };
}

// invariant: what an earlier engine left is settled first, then the machines kept running are looked at.
export function firstOf(settle: First, keeping: Keeping | undefined): First {
    return async (context, at, tell) => {
        await settle(context, at, tell);
        await keeping?.tick(context, tell);
    };
}
