import type { Extension } from '../../../../extension/extension.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Home } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { thisMacCreation } from '../../../../kernel/record/forgotten.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import { noMachine, scoped } from '../../../host/host.ts';
import type { Here, Open } from '../../../host/host.ts';
import type { Resolved } from './configuration.ts';
import type { Histories } from './gateway/histories.ts';
import { handle, noFleet } from './handle.ts';
import type { Fleet as Reached } from './handle.ts';
import { hereOnly, knownOver } from './here.ts';
import type { Openers } from './here.ts';
import type { Fleet, Made, Spaces } from './spaces.ts';
import type { Declared, Switches } from './switches.ts';

// value: what a part's handle is opened with: the histories and the shelf of the memory, each read once the memory is
// composed, the home of This Mac, the process the engine runs as, and the spaces.
export type Opening = {
    readonly histories: () => Histories;
    readonly homed: (() => Promise<Home>) | undefined;
    readonly process: number;
    readonly shelf: () => Shelf;
    readonly spaces: Spaces | undefined;
};

// value: what the spaces give once the parts are judged: the configuration resolved, what a machine follows, and the
// machines; each part's handle reads them as they are then.
export type Settled = { configuration?: Resolved; declared: Declared; fleet: Fleet; here?: Here };

// value: the machines a part meets: the space's, read when asked (it is composed after the switches); one it says
// nothing of Spwn did not make.
// `locate` is the one lookup of a machine by a word typed, and it refuses a build guest as no machine, so no caller by
// name reaches one; `locateBuilding` alone reaches it, and only the engine's own opener asks it (LA-L9E).
// The creation of This Mac is its own, and a fleet that says none keys a machine by its word.
export function reachedOf(fleet: () => Fleet): Reached & {
    readonly creation: (context: Context, machine: string) => Promise<string>;
    readonly locateBuilding: Reached['locate'];
    readonly made: Made;
} {
    const locateBuilding: Reached['locate'] = async (context, machine) =>
        await (fleet().locate ?? noFleet.locate)(context, machine);
    return {
        address: async (context, machine) =>
            await (fleet().address ?? noFleet.address)(context, machine),
        creation: async (context, machine) => {
            if (machine === thisMac) {
                return thisMacCreation;
            }
            const { creation } = fleet();
            return creation === undefined ? machine : await creation(context, machine);
        },
        locate: async (given, machine) => {
            const context = fleet().looking?.(given) ?? given;
            const found = await locateBuilding(context, machine);
            if (await (fleet().building?.(context, found) ?? Promise.resolve(false))) {
                throw noMachine.of(machine);
            }
            return found;
        },
        locateBuilding,
        made: async (context, machine) =>
            await (fleet().made?.(context, machine) ?? Promise.resolve(false)),
        run: async (context, machine, command) =>
            await (fleet().run ?? noFleet.run)(context, machine, command),
    };
}

// value: how a part reaches a machine: its handle opened on a machine the space gives, holding the values of the
// section named after it, the histories, the home and the one port of root of the spaces; and that handle scoped by
// what the part declared. A call or a page of an extension locates its machine through the one lookup by name, which
// refuses a build guest as no machine; the engine's own steps of its build, its jobs and its checks reach it through the
// handle they open, locating it by the one internal lookup (LA-L9E).
export function openers(given: Opening, settled: Settled, switches: Switches): Openers {
    const reached = reachedOf(() => settled.fleet);
    const known = knownOver(() => settled.fleet, given.shelf);
    const port = given.spaces?.root?.(reached.made);
    const opening =
        (part: Extension, locate: Reached['locate']): Open =>
        async (asked, word) => {
            const context = settled.fleet.looking?.(asked) ?? asked;
            const machine = await locate(context, word);
            return handle({
                creation: await reached.creation(context, machine),
                facts: await known.seen(context, machine, part.adapters !== undefined),
                fleet: reached,
                histories: given.histories(),
                homed: given.homed,
                machine,
                of: part,
                port,
                process: given.process,
                switches,
                values: settled.configuration?.values(part.name) ?? new Map(),
            });
        };
    const named = (part: Extension): Open => opening(part, reached.locate);
    const handed = (part: Extension): Open => opening(part, reached.locateBuilding);
    return {
        known,
        open: hereOnly(named, switches),
        opened: (part) => async (context, machine) =>
            scoped(part, await handed(part)(context, machine)),
    };
}
