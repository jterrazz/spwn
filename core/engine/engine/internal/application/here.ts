import { applies } from '../../../../extension/adapter.ts';
import type { Extension } from '../../../../extension/extension.ts';
import { thisMac } from '../../../../extension/machine.ts';
import { thisMacCreation } from '../../../../kernel/record/forgotten.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import type { Open } from '../../../host/host.ts';
import { notHere } from '../../contract/facts.ts';
import { switchedOff } from '../../contract/switches.ts';
import { switchedOn } from './active.ts';
import { Known } from './facts.ts';
import { noFleet } from './handle.ts';
import type { Opened } from './planned.ts';
import type { Fleet } from './spaces.ts';
import type { Switches } from './switches.ts';

// value: how the parts reach a machine: what the machines say they are, the handle a page or a call opens, and the
// one a job, a check or a key opens.
export type Openers = {
    readonly known: Known;
    readonly open: (part: Extension) => Open;
    readonly opened: Opened;
};

// invariant: a page or a call of a part named for a machine it does not apply to, or of a part switched off there, is
// refused before it runs, in the engine's words (plan amendment 159); its jobs and its checks are the beat's and the
// needs' to skip. A part marked `opt` answers while off, its calls being what turns it on; for any other, a switch that
// cannot be read refuses the call too, saying why.
export function hereOnly(
    handed: (part: Extension) => Open,
    switches: Pick<Switches, 'holds' | 'turnedOn'>,
): (part: Extension) => Open {
    return (part) => async (context, machine) => {
        const opened = await handed(part)(context, machine);
        if (!applies(part, opened.facts())) {
            throw notHere.of(`${part.name} on ${machine}`);
        }
        if (part.opt !== true && switches.holds(part.name)) {
            const on = await switchedOn(switches, context, part.name, opened.name());
            if (!on) {
                throw switchedOff.of(`${part.name} on ${machine}`);
            }
        }
        return opened;
    };
}

// value: what the machines say they are, each read through the door its commands take, kept in the memory.
export function knownOver(fleet: () => Fleet, shelf: () => Shelf): Known {
    return new Known({
        creation: async (context, machine) =>
            machine === thisMac
                ? thisMacCreation
                : ((await fleet().creation?.(context, machine)) ?? machine),
        recorded: async (context, machine) =>
            await (fleet().system?.(context, machine) ?? Promise.resolve('')),
        run: async (context, machine, command) =>
            await (fleet().run ?? noFleet.run)(context, machine, command),
        shelf,
    });
}
