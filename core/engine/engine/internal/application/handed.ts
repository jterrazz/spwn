import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Guests, Vault } from '../../../vault/composition.ts';
import { noFleet } from './handle.ts';
import type { Fleet, Reach } from './spaces.ts';

// invariant: the vault reaches a machine as the space says it is, and is told the status of a command alone: what a guest
// wrote stops here. A space that cannot prove a machine proves none.
export function guestsOf(fleet: Fleet): Guests {
    return {
        proved: async (context, machine) =>
            await (fleet.proved?.(context, machine) ?? Promise.resolve(false)),
        run: async (context, machine, command, input) => {
            const ran = await (fleet.run ?? noFleet.run)(context, machine, command, input);
            return ran.exit;
        },
        stopped: async (context, machine) =>
            await (fleet.stopped?.(context, machine) ?? Promise.resolve(false)),
        system: async (context, machine) =>
            await (fleet.system?.(context, machine) ?? Promise.resolve('')),
    };
}

// invariant: a machine that started keeps running whatever the vault answered. The notice names the machine and why, and
// never a secret, since a notice is shown on a locked screen.
export function handedAt(
    vault: () => Pick<Vault, 'started'>,
    tell: Reach['tell'],
): Reach['started'] {
    return async (context: Context, machine: string) => {
        const why = await vault()
            .started(context, machine)
            .catch(() => 'the vault could not be read');
        if (why !== undefined) {
            tell(
                `${machine} started without a secret you approved`,
                `${why}. Solve it, then restart ${machine}.`,
            );
        }
    };
}
