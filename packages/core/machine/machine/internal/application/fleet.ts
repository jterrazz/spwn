import { bind, bindPlan, bindWatch } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Known } from '../../../../kernel/confirmation/known.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Program as Kept, Page, Fleet as Snapshot } from '../../contract/documents.ts';
import {
    copy,
    exec as executing,
    list,
    logs,
    read,
    ssh as session,
    watch,
} from '../../contract/machines.ts';
import { rebuild, keep as retaining } from '../../contract/rebuild.ts';
import { unshared } from '../domain/machine.ts';
import { roomless } from '../domain/program.ts';
import { changedOnly } from './changed.ts';
import { Copier } from './copy.ts';
import type { Home } from './copy.ts';
import { copying } from './copying.ts';
import type { Scoped } from './detailed.ts';
import type { Guests } from './gateway/guest.ts';
import type { Host, Running } from './gateway/host.ts';
import { knowing, knownBy } from './known.ts';
import { Machines } from './machines.ts';
import type { Marks } from './marks.ts';
import { changing } from './planned.ts';
import type { Making } from './planned.ts';
import { Keeper } from './program.ts';
import type { Program } from './program.ts';
import { exec, ssh } from './reach.ts';
import type { Reaching } from './reaching.ts';
import { closed, retain } from './rebuild.ts';
import { upkept } from './running.ts';
import type { Said } from './running.ts';
import { silenced } from './silenced.ts';
import type { Owed } from './starting.ts';
import type { Keep } from './unkept.ts';
import type { Unplaced } from './unplaced.ts';

// value: what a fleet of the engine's own is composed with beside its host: the way into its machines and whether Spwn
// made each, the owner's home a copy reaches, the folder a path of this Mac that is not absolute is read from, how the
// owner's ssh reaches a machine, and the guest's own program this build ships for each system a machine runs. A fleet
// given none of them pins, dials, reaches and keeps nothing. `booted` is the way in a start's keep dials through, the
// first dial after a start, which waits for the guest's sshd; `guests` when none is given. `clock` dates a machine's
// silence and its waits.
export type Given = Making & {
    readonly booted?: Guests;
    readonly clock: () => Date;
    readonly guests?: Guests;
    readonly home?: (context: Context) => Promise<Home>;
    readonly made?: (context: Context, name: string) => Promise<boolean>;
    // value: what names and tracks copies in this fleet.
    readonly marks: Marks;
    readonly programs?: ReadonlyMap<string, Program>;
    readonly project?: string;
    readonly reaching?: Reaching;
    // value: what keeps the last word a machine's owner said of it; none keeps none.
    readonly said?: Said;
    // value: what each machine was given, said with its details; none says none.
    readonly scoped?: Scoped | undefined;
    // value: the machines kept running that should run, which hold their room; none keeps none.
    readonly owed?: Owed;
    // value: what follows a machine that runs whole after a start, answering what whoever asked it should know; it never
    // fails the start.
    readonly started?: ((context: Context, id: string) => Promise<string | undefined>) | undefined;
    readonly unplaced?: undefined | Unplaced;
    // value: what tells the owner at this Mac, by a title and a body, what a start left undone.
    readonly warn?: ((title: string, body: string) => void) | undefined;
};

// value: the states of a machine whose guest was never made or cannot be read: no part beats or checks it.
const absent: ReadonlySet<string> = new Set(['not-made', 'unread']);

// value: the fleet as the engine holds it: the calls anyone asks, and what only the engine does for the parts it hosts
// and itself: finding a machine, naming the machines that are there, a machine not made left out, running a command on one and stopping it; the
// way into its machines, whether Spwn made one, the guest's own program kept in one, and the same fleet whose copies
// read a path of this Mac that is not absolute from the folder of a project.
export type Fleet = {
    // value: one public guest, excluding build guests, with its id and display name from the same record.
    readonly resolve: (context: Context, name: string) => Promise<Known>;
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
    readonly run: Running;
    // value: a machine kept running started by the engine, its owner's last word left as it is; what its boot has
    // to tell him is heard first, before what is told of its program. It answers why there was no room for it, so it
    // was not started, none when it was.
    readonly start: (
        context: Context,
        id: string,
        heard: (note: string) => void,
    ) => Promise<FailureError | undefined>;
    // value: whether the machine ran and is stopped now, its disk kept; one that does not run is left as it is.
    readonly stop: (context: Context, name: string) => Promise<boolean>;
    // value: the system the machine runs, `linux` or `macos`, as its record holds it; empty where it holds none.
    readonly system: (context: Context, name: string) => Promise<string>;
};

function retention(machines: Machines): readonly Handler[] {
    return [
        bind(retaining, async (context, input) => await retain(context, machines, input.machine)),
        bind(rebuild, closed),
    ];
}

// value: how a machine that just started is brought to the program this build ships for its system, and what whoever
// asked the start should know of it.
type Bring = Keep;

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
// program for is left as it is. A machine whose disk has no room for it stays on with the program it had, and that is
// told at this Mac, since nobody may watch the start, and to whoever asked it.
function keeping(given: Given, machines: () => Machines): Bring | undefined {
    const { programs } = given;
    if (programs === undefined) {
        return undefined;
    }
    return async (context, name, system) => {
        const program = programs.get(system);
        if (program === undefined) {
            return;
        }
        const keeper = new Keeper({
            guests: given.booted ?? given.guests ?? undialed,
            machines: machines(),
            made: given.made ?? unmade,
            program,
        });
        const { full, machine } = await keeper.keep(context, name);
        if (full === undefined) {
            return;
        }
        const [title, body] = roomless(machine, full === 'answers');
        given.warn?.(title, body);
        return `${title}: ${body}`;
    };
}

// invariant: what follows a start is asked once the machine holds this build's program, never of one a failed keep stops.
function followed(bring: Bring | undefined, started: Given['started']): Keep | undefined {
    if (bring === undefined && started === undefined) {
        return undefined;
    }
    return async (context, name, system) => {
        const notes = [await bring?.(context, name, system), await started?.(context, name)];
        const said = notes.filter((note) => note !== undefined);
        return said.length === 0 ? undefined : said.join(' ');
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
                return tell(compose === undefined ? guests : await compose(context, guests));
            });
        });
}

function copies(copier: Copier): Handler {
    return bindPlan(
        copy,
        async (context, input) => await copier.copy(context, input),
        async (context, input) => await copying(copier, context, input),
    );
}

// invariant: the calls of the machines over a host, each page every part of the program shows on a machine answered
// with a machine's detail; a start keeps the program this build ships, or, in a proof alone, the keep it is handed.
function fleetOf(
    host: Host,
    pages: readonly Page[],
    given: Given,
    proved: Bring | undefined,
): Fleet {
    const guests = given.guests ?? undialed;
    const made = given.made ?? unmade;
    const keep = followed(proved ?? keeping(given, () => machines), given.started);
    const machines: Machines = new Machines({
        host,
        owed: given.owed,
        pages,
        unplaced: given.unplaced,
        unshared,
        ...(given.reaching === undefined ? {} : { reaching: given.reaching }),
        ...(given.said === undefined ? {} : { said: given.said }),
        ...(given.scoped === undefined ? {} : { scoped: given.scoped }),
        ...withKeep(keep),
    });
    const watching = watchOver(machines);
    const planned = changing(machines, given);
    const { home, marks, project = '' } = given;
    const copier = new Copier({ guests, home, machines, marks, project });
    return {
        watching,
        resolve: async (context, name) => await knownBy(machines, context, name),
        calls: [
            bind(list, async (context, input) => await machines.list(context, input)),
            bind(read, async (context, input) => await machines.read(context, input)),
            planned.create,
            ...retention(machines),
            planned.start,
            planned.stop,
            knowing(planned.remove, machines),
            planned.edit,
            planned.restart,
            planned.cleanup,
            watching(),
            bind(logs, async (context, input) => await machines.logs(context, input)),
            bind(session, async (context, input) => await ssh(machines, context, input)),
            bind(executing, async (context, input) => await exec(machines, context, input)),
            copies(copier),
        ],
        find: async (context, name) => await idOf(machines, context, name),
        guests,
        keep: async (context, name, through, program) =>
            await new Keeper({ guests: through, machines, made, program }).keep(context, name),
        made,
        names: async (context) => {
            const fleet = await machines.list(context, {});
            return fleet.machines.filter((one) => !absent.has(one.state)).map((one) => one.id);
        },
        reaching: (folder) => fleetOf(host, pages, { ...given, project: folder }, proved),
        ...running(machines),
    };
}

// value: what the engine does of the running of one machine: a command run on it, its start, its stop, its system.
function running(machines: Machines): Pick<Fleet, 'run' | 'start' | 'stop' | 'system'> {
    return {
        run: machines.run,
        start: async (...asked) => await upkept(machines, ...asked),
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
export function kept(host: Host, pages: readonly Page[], given: Given, keep: Bring): Fleet {
    return fleetOf(silenced(host, given.clock), pages, given, keep);
}

async function idOf(machines: Machines, context: Context, name: string): Promise<string> {
    const found = await machines.machine(context, name, true);
    return found.id;
}
