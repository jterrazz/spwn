import type { Extension } from '../../../../extension/extension.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Home, Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Found } from '../../../../kernel/confirmation/known.ts';
import { thisMacCreation } from '../../../../kernel/record/forgotten.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import type { Mark } from '../../../../kernel/secret/mark.ts';
import { scoped } from '../../../host/host.ts';
import type { Here, Open } from '../../../host/host.ts';
import type { Resolved } from './configuration.ts';
import type { Histories } from './gateway/histories.ts';
import { handle, noFleet } from './handle.ts';
import type { Fleet as Reached } from './handle.ts';
import { hereOnly, knownOver } from './here.ts';
import type { Openers } from './here.ts';
import { unkept } from './keeping.ts';
import type { Fleet, Machinery, Made } from './machinery.ts';
import { isStopped } from './reads.ts';
import type { Declared, Switches } from './switches.ts';

// value: what a part's handle is opened with: the histories and the shelf of the memory, each read once the memory is
// composed, the home of This Mac, the engine's one clock, the process the engine runs as, and the machinery.
export type Opening = {
    readonly histories: () => Histories;
    readonly homed: (() => Promise<Home>) | undefined;
    readonly now: () => Date;
    readonly reach: { readonly mark: Mark };
    readonly process: number;
    readonly shelf: () => Shelf;
    readonly machinery: Machinery | undefined;
};

// value: what the machinery gives once the parts are judged: the configuration resolved, what a machine follows, and the
// machines; each part's handle reads them as they are then.
export type Settled = { configuration?: Resolved; declared: Declared; fleet: Fleet; here?: Here };

type Resolve = (context: Context, word: string) => Promise<Found>;

// value: the machines a part meets: the machinery's, read when asked (it is composed after the switches); one it says
// nothing of Spwn did not make.
// invariant: a fleet with build guests resolves public names separately. Only the internal opener reaches
// a build guest. The public handle's id and display name come from one resolution.
export function reachedOf(fleet: () => Fleet): Reached & {
    readonly creation: (context: Context, machine: string) => Promise<string>;
    readonly locateBuilding: Resolve;
    readonly resolve: Resolve;
    readonly made: Made;
} {
    const locateBuilding: Resolve = async (context, machine) => ({
        id: await (fleet().locate ?? noFleet.locate)(context, machine),
    });
    const resolve: Resolve = async (context, machine) =>
        await (fleet().resolve ?? locateBuilding)(context, machine);
    return {
        // invariant: read at each asking, as the rest: the machines are composed after the parts.
        get pulls() {
            return fleet().pulls;
        },
        address: async (context, machine) =>
            await (fleet().address ?? noFleet.address)(context, machine),
        creation: async (context, machine) => {
            if (machine === thisMac) {
                return thisMacCreation;
            }
            const { creation } = fleet();
            return creation === undefined ? machine : await creation(context, machine);
        },
        locate: async (context, machine) => {
            const found = await resolve(context, machine);
            return found.id;
        },
        resolve,
        locateBuilding,
        made: async (context, machine) =>
            await (fleet().made?.(context, machine) ?? Promise.resolve(false)),
        run: async (context, machine, command, input) =>
            await (fleet().run ?? noFleet.run)(context, machine, command, input),
        upheld: async (context, machine, keep) =>
            (await fleet().upholding?.upheld(context, machine, keep)) ?? unkept,
    };
}

// value: how a part reaches a machine: its handle opened on a machine the machinery gives, holding the values of the
// section named after it, the histories, the home and the one port of root of the machinery; and that handle scoped by
// what the part declared. A call or a page of an extension locates its machine through the one lookup by name, which
// refuses a build guest as no machine; the engine's own steps of its build, its jobs and its checks reach it through the
// handle they open, locating it by the one internal lookup.
export function openers(given: Opening, settled: Settled, switches: Switches): Openers {
    const reached = reachedOf(() => settled.fleet);
    const known = knownOver(() => settled.fleet, given.shelf);
    const port = given.machinery?.root?.(reached.made);
    const opening =
        (part: Extension, locate: Resolve): Open =>
        async (asked, word) => {
            const { looking, naming } = settled.fleet;
            const finding = async (its: Context, one: string): Promise<Context> =>
                (await naming?.(its, one)) ?? looking?.(its) ?? its;
            const context = await finding(asked, word);
            const { id: machine, name, others = [], seen = '' } = await locate(context, word);
            const opened = handle({
                creation: await reached.creation(context, machine),
                facts: await known.seen(context, machine, part.adapters !== undefined),
                fleet: reached,
                histories: given.histories(),
                homed: given.homed,
                machine,
                mark: given.reach.mark,
                now: given.now,
                of: part,
                port,
                process: given.process,
                switches,
                values: settled.configuration?.values(part.name) ?? new Map(),
            });
            const near: Pick<Machine, 'mac' | 'stopped'> =
                machine === thisMac
                    ? {}
                    : {
                          mac: async (its) => await handed(part)(its, thisMac),
                          stopped: async (its) =>
                              await isStopped(settled.fleet, await finding(its, machine), machine),
                      };
            return name === undefined
                ? { ...opened, ...near }
                : { ...opened, ...near, display: name, known: { id: machine, name, others, seen } };
        };
    const named = (part: Extension): Open => opening(part, reached.resolve);
    const handed = (part: Extension): Open => opening(part, reached.locateBuilding);
    return {
        known,
        open: hereOnly(named, switches),
        opened: (part) => async (context, machine) =>
            scoped(part, await handed(part)(context, machine)),
    };
}
