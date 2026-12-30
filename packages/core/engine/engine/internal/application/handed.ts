import type { Context } from '../../../../kernel/confirmation/context.ts';
import { noMachine } from '../../../host/host.ts';
import type { Guests, Vault } from '../../../vault/composition.ts';
import { noFleet } from './handle.ts';
import type { Fleet, Reach } from './machinery.ts';

// invariant: the vault reaches a machine as the machinery says it is, and is told the status of a command alone: what a guest
// wrote stops here. Machinery that cannot prove a machine proves none.
export function guestsOf(fleet: Fleet): Guests {
    return {
        proved: async (context, machine) =>
            await (fleet.proved?.(context, machine) ?? Promise.resolve(false)),
        rooted: async (context, machine, step) => {
            if (fleet.rooted === undefined) {
                throw noMachine.of(machine);
            }
            await fleet.rooted(context, machine, step);
        },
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

// value: what was not handed, told at this Mac, and as whoever asked the start is answered it.
function told(tell: Reach['tell'], machine: string, why: string): string {
    const title = `${machine} started without a secret you approved`;
    const body = `${why}. Solve it, then restart ${machine}.`;
    tell(title, body);
    return `${title}: ${body}`;
}

// invariant: a machine that started keeps running whatever the vault answered. What was not handed is told at this Mac and
// to whoever asked the start, another device too. Both name the machine and why, and never a secret, since a notice is
// shown on a locked screen.
export function handedAt(
    vault: () => Pick<Vault, 'started'>,
    tell: Reach['tell'],
): Reach['started'] {
    return async (context: Context, machine: string) => {
        const why = await vault()
            .started(context, machine)
            .catch(() => 'the vault could not be read');
        return why === undefined ? why : told(tell, machine, why);
    };
}
