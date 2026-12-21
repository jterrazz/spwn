import { bind, bindPlan, bindWatch } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Program as Kept, Page, Ran, Fleet as Snapshot } from '../../contract/documents.ts';
import {
    cleanup,
    copy,
    create,
    edit,
    exec as executing,
    list,
    logs,
    read,
    remove,
    restart,
    ssh as session,
    start,
    stop,
    watch,
} from '../../contract/machines.ts';
import { thisMacName } from '../../contract/modes.ts';
import { rebuild, keep as retaining } from '../../contract/rebuild.ts';
import { unshared } from '../domain/machine.ts';
import { folded } from '../domain/name.ts';
import { changedOnly } from './changed.ts';
import { Copier } from './copy.ts';
import type { Home } from './copy.ts';
import type { Guests } from './gateway/guest.ts';
import type { Host, Machinefiles } from './gateway/host.ts';
import { instance, resolved } from './instance.ts';
import { Machines } from './machines.ts';
import { measured } from './measured.ts';
import { creation, starting } from './plans.ts';
import { Keeper } from './program.ts';
import type { Program } from './program.ts';
import { exec, ssh } from './reach.ts';
import type { Reaching } from './reaching.ts';
import { closed, retain } from './rebuild.ts';
import { silenced } from './silenced.ts';

// value: what a fleet of the engine's own is composed with beside its host: the way into its machines and whether Spwn
// made each, the owner's home a copy reaches, the folder a path of this Mac that is not absolute is read from, how the
// owner's ssh reaches a machine, and the guest's own program this build ships for each system a machine runs. A fleet
// given none of them pins, dials, reaches and keeps nothing. `booted` is the way in a start's keep dials through, the
// first dial after a start, which waits for the guest's sshd; `guests` when none is given. `clock` dates a machine's
// silence and its waits, the system's when none is given.
export type Given = {
    readonly booted?: Guests;
    readonly clock?: () => Date;
    readonly guests?: Guests;
    readonly home?: (context: Context) => Promise<Home>;
    readonly made?: (context: Context, name: string) => Promise<boolean>;
    // value: the reader and the follow of a Machinefile a create `--from` is an instance of (ADR-029, I1).
    readonly machinefiles?: Machinefiles | undefined;
    readonly programs?: ReadonlyMap<string, Program>;
    readonly project?: string;
    readonly reaching?: Reaching;
    // value: the name This Mac's first run gave it, and whether it gave one; none where no first run names This Mac.
    readonly thisMac?: (context: Context) => Promise<readonly [name: string, found: boolean]>;
};

// value: the state of a machine whose make wrote its record and never its guest: no part beats or checks it.
const notMade = 'not-made';

// value: the fleet as the engine holds it: the calls anyone asks, and what only the engine does for the parts it hosts
// and itself: finding a machine, naming the machines that are there, a machine not made left out, running a command on one and stopping it; the
// way into its machines, whether Spwn made one, the guest's own program kept in one, and the same fleet whose copies
// read a path of this Mac that is not absolute from the folder of a project.
export type Fleet = {
    // value: one public guest, excluding build guests, with its id and display name from the same record.
    readonly resolve: (context: Context, name: string) => Promise<{ id: string; name: string }>;
    readonly calls: readonly Handler[];
    readonly watching: (
        compose?: (context: Context, guests: Snapshot) => Promise<Snapshot>,
    ) => Handler;
    // value: the id of the machine a word names, its name or its id in any case.
    readonly find: (context: Context, name: string) => Promise<string>;
    readonly guests: Guests;
    readonly keep: (
        context: Context,
        name: string,
        guests: Guests,
        program: Program,
    ) => Promise<Kept>;
    readonly made: (context: Context, name: string) => Promise<boolean>;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly reaching: (project: string) => Fleet;
    readonly run: (context: Context, name: string, command: readonly string[]) => Promise<Ran>;
    // value: whether the machine ran and is stopped now, its disk kept; one that does not run is left as it is.
    readonly stop: (context: Context, name: string) => Promise<boolean>;
    // value: the system the machine runs, `linux` or `macos`, as its record holds it; empty where it holds none.
    readonly system: (context: Context, name: string) => Promise<string>;
};

// invariant: the name This Mac's first run gave it names This Mac in `--machine` (LA-L8 F7), so no machine is made or
// renamed under it, its case aside: a machine of that name would take This Mac's calls while it stands, then hand them
// back unasked once deleted (LA-L9 read finding 4). It is read only by a make or a rename that names one.
async function notThisMac(
    context: Context,
    thisMac: Given['thisMac'],
    typed: string,
): Promise<void> {
    if (thisMac === undefined || typed === '') {
        return;
    }
    const [given, found] = await thisMac(context);
    if (found && folded(given) === folded(typed)) {
        throw thisMacName.of(typed);
    }
}

function retention(machines: Machines): readonly Handler[] {
    return [
        bind(retaining, async (context, input) => await retain(context, machines, input.machine)),
        bind(rebuild, closed),
    ];
}

function making(machines: Machines, given: Given): Handler {
    return bindPlan(
        create,
        async (context, input) => {
            await notThisMac(context, given.thisMac, input.name);
            return await instance(machines, given.machinefiles, context, input);
        },
        async (context, input) => {
            await notThisMac(context, given.thisMac, input.name);
            return await creation(
                machines,
                context,
                await resolved(given.machinefiles, context, input),
            );
        },
    );
}

function booting(machines: Machines): Handler {
    return bindPlan(
        start,
        async (context, input) => await machines.start(context, input),
        async (context, input) => await starting(machines, context, input),
    );
}

function cleaning(machines: Machines): Handler {
    const { host } = machines;
    return bind(
        cleanup,
        async (context, input) =>
            await measured(context, host, async (asked) => await machines.cleanup(asked, input)),
    );
}

function editing(machines: Machines, thisMac: Given['thisMac']): Handler {
    return bind(edit, async (context, input) => {
        await notThisMac(context, thisMac, input.name);
        return await machines.edit(context, input);
    });
}

// value: how a machine that just started is brought to the program this build ships for its system.
type Keep = (context: Context, name: string, system: string) => Promise<void>;

// value: the way in of a fleet whose machines the engine did not make: none is pinned, and a dial is refused.
const undialed: Guests = {
    dial: async () =>
        await Promise.reject(new Error('this engine dials no machine it did not make')),
    pinned: async () => await Promise.resolve(''),
};

async function unmade(): Promise<boolean> {
    return await Promise.resolve(false);
}

// invariant: a machine that just started is brought to the program this build ships for its system, through the pin
// its record holds, so a start answers only once the guest runs this build's program; a system this build ships no
// program for is left as it is.
function keeping(given: Given, machines: () => Machines): Keep | undefined {
    const { programs } = given;
    if (programs === undefined) {
        return undefined;
    }
    return async (context, name, system) => {
        const program = programs.get(system);
        if (program !== undefined) {
            const keeper = new Keeper({
                guests: given.booted ?? given.guests ?? undialed,
                machines: machines(),
                made: given.made ?? unmade,
                program,
            });
            await keeper.keep(context, name);
        }
    };
}

function withKeep(keep: Keep | undefined): { readonly keep?: Keep } {
    return keep === undefined ? {} : { keep };
}

// invariant: compare the complete list once, after reading the guests and any local title on every tick.
function watchOver(machines: Machines): Fleet['watching'] {
    return (compose) =>
        bindWatch(watch, async (context, input, each) => {
            const tell = changedOnly(each);
            await machines.watch(context, async () => {
                const guests = await machines.list(context, input);
                tell(compose === undefined ? guests : await compose(context, guests));
            });
        });
}

// invariant: the calls of the machines over a host, each page every part of the program shows on a machine answered
// with a machine's detail; a start keeps the program this build ships, or, in a proof alone, the keep it is handed.
function fleetOf(
    host: Host,
    pages: readonly Page[],
    given: Given,
    proved: Keep | undefined,
): Fleet {
    const guests = given.guests ?? undialed;
    const made = given.made ?? unmade;
    const machines: Machines = new Machines({
        host,
        pages,
        unshared,
        ...(given.reaching === undefined ? {} : { reaching: given.reaching }),
        ...withKeep(proved ?? keeping(given, () => machines)),
    });
    const watching = watchOver(machines);
    const copier = new Copier({ guests, home: given.home, machines, project: given.project ?? '' });
    return {
        watching,
        resolve: async (context, name) => {
            const found = await machines.machine(context, name);
            return { id: found.id, name: found.name };
        },
        calls: [
            bind(list, async (context, input) => await machines.list(context, input)),
            bind(read, async (context, input) => await machines.read(context, input)),
            making(machines, given),
            ...retention(machines),
            booting(machines),
            bind(stop, async (context, input) => await machines.halt(context, input)),
            bind(remove, async (context, input) => await machines.delete(context, input)),
            editing(machines, given.thisMac),
            bind(restart, async (context, input) => await machines.restart(context, input)),
            cleaning(machines),
            watching(),
            bind(logs, async (context, input) => await machines.logs(context, input)),
            bind(session, async (context, input) => await ssh(machines, context, input)),
            bind(executing, async (context, input) => await exec(machines, context, input)),
            bind(copy, async (context, input) => await copier.copy(context, input)),
        ],
        find: async (context, name) => await idOf(machines, context, name),
        guests,
        keep: async (context, name, through, program) =>
            await new Keeper({ guests: through, machines, made, program }).keep(context, name),
        made,
        names: async (context) => {
            const fleet = await machines.list(context, {});
            return fleet.machines.filter((one) => one.state !== notMade).map((one) => one.id);
        },
        reaching: (project) => fleetOf(host, pages, { ...given, project }, proved),
        run: async (context, name, command) => await machines.run(context, name, command),
        stop: async (context, name) => await machines.stop(context, name),
        system: async (context, name) => {
            const record = await machines.machine(context, name, true);
            return record.build === true ? '' : (record.system ?? '');
        },
    };
}

// value: the fleet over a host, as the composition composes it: a start keeps the program this build ships.
export function over(host: Host, pages: readonly Page[], given: Given): Fleet {
    return fleetOf(silenced(host, given.clock), pages, given, undefined);
}

// value: the fleet whose start keeps what a proof hands; the proofs alone import it.
export function kept(host: Host, pages: readonly Page[], given: Given, keep: Keep): Fleet {
    return fleetOf(silenced(host, given.clock), pages, given, keep);
}

async function idOf(machines: Machines, context: Context, name: string): Promise<string> {
    const found = await machines.machine(context, name, true);
    return found.id;
}
