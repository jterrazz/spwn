import { besideOf } from '../../../../kernel/call/beside.ts';
import { progressOf } from '../../../../kernel/call/progress.ts';
import { recordTarget } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { waits } from '../../contract/inputs.ts';
import type { StartInput } from '../../contract/inputs.ts';
import { start as startCall } from '../../contract/machines.ts';
import { noMemory } from '../../contract/modes.ts';
import { acted } from '../domain/acted.ts';
import { cramped, spared } from '../domain/holders.ts';
import type { Holder } from '../domain/holders.ts';
import { macOS, roomless, start } from '../domain/machine.ts';
import type { Machine } from '../domain/machine.ts';
import { called } from '../domain/name.ts';
import type { Host } from './gateway/host.ts';
import { Moves } from './moves.ts';
import type { Waiter } from './moves.ts';
import { hosting } from './shown.ts';

// value: how a start is asked: by whom it names, whether it waits or goes on without room, and whether Spwn makes it by
// itself, with nobody watching.
export type Starting = Partial<StartInput> &
    Pick<StartInput, 'name'> & { readonly unwatched?: true };

// value: the machines kept running that should run, each by its id, whether they run or not.
export type Owed = (context: Context) => Promise<ReadonlySet<string>>;

// value: what runs the machines, and which of them are owed their room; none is where nothing keeps any.
export type Rooms = { readonly host: Host; readonly owed?: Owed | undefined };

// value: how often a start that waits looks again, in milliseconds, for a machine that stopped by itself.
const beat = 5000;

const movesOf = (host: Host): Moves => host.moves ?? new Moves();

// value: the machine a start names, as it stands now, the start as its room is judged, and why one has no room beside
// the others now, none when it has.
type Look = {
    readonly asked: Waiter;
    readonly lacks: (asked: Waiter) => FailureError | undefined;
    readonly machine: Machine;
};

// invariant: a start a person asks may fill the memory of the Mac; one that waits, or that nobody watches, leaves the Mac
// its share, and one told to go on anyway is not judged on memory at all.
function leavesOf(input: Starting): number {
    if (input.anyway === 'true') {
        return Number.NEGATIVE_INFINITY;
    }
    return input.unwatched === true || waits(input) ? spared : 0;
}

// value: a machine with the memory it is given now; one whose size does not answer holds what nobody knows.
export async function placeOf(context: Context, host: Host, machine: Machine): Promise<Holder> {
    const { id, name } = machine;
    const sized = await host.sized(context, id).catch(() => undefined);
    return { id, name, size: sized?.memory };
}

type Read = {
    // value: the machines kept running that are stopped, by their ids.
    readonly comesBack: ReadonlySet<string>;
    readonly fleet: readonly Machine[];
    readonly memory: number | undefined;
    readonly moves: Moves;
    readonly places: readonly Holder[];
};

// value: why a start has no room beside the machines that run or start and the stopped ones told, none when it has.
function beside(read: Read, asked: Waiter, told: ReadonlySet<string>): FailureError | undefined {
    const { comesBack, fleet, memory, moves, places } = read;
    const { id, name } = asked.place;
    const counted = places.filter((one) => !comesBack.has(one.id) || told.has(one.id));
    const holders = new Map([...counted, ...moves.starting()].map((one) => [one.id, one]));
    holders.delete(id);
    return (
        roomless(
            fleet,
            { id, name, system: asked.mac ? macOS : '' },
            (one) => moves.has(one) || told.has(one),
        ) ?? cramped(memory, asked.place, [...holders.values()], asked.leaves)
    );
}

// invariant: a kept machine that stopped holds its room only while it could start beside those that run now: one that
// could not would hold back a start that fits, for nothing.
function lacking(read: Read, asked: Waiter): FailureError | undefined {
    const none = new Set<string>();
    if (!asked.waits || read.comesBack.has(asked.place.id)) {
        return beside(read, asked, none);
    }
    const macs = new Set(read.fleet.filter((one) => one.system === macOS).map((one) => one.id));
    const back = read.places
        .filter((one) => read.comesBack.has(one.id))
        .filter((place) => {
            const again = { leaves: spared, mac: macs.has(place.id), place, waits: false };
            return beside(read, again, none) === undefined;
        });
    return beside(read, asked, new Set(back.map((one) => one.id)));
}

// invariant: a machine that runs or starts as it is judged counts. One whose start began or ended since the reading may
// be in neither, or in one too many, so the machines are read again. One kept running that stopped holds its room and its
// place against a start that waits, unless that start is of a kept one too, so none of them waits for another for ever.
async function looked(context: Context, { host, owed }: Rooms, input: Starting): Promise<Look> {
    const moves = movesOf(host);
    const wanted = called(input.name);
    for (;;) {
        const { turned } = moves;
        const due = (await owed?.(context)) ?? new Set<string>();
        const fleet = await hosting(wanted, host.machines(context));
        const machine = acted(fleet, wanted);
        recordTarget(context, startCall.name, machine.name);
        start(machine);
        const comesBack = new Set(
            fleet.filter((one) => one.state === 'stopped' && due.has(one.id)).map((one) => one.id),
        );
        const holding = fleet.filter((one) => one.state === 'running' || comesBack.has(one.id));
        const [memory, place, ...places] = await Promise.all([
            host.memory?.(context),
            placeOf(context, host, machine),
            ...holding.map(async (one) => await placeOf(context, host, one)),
        ]);
        if (turned === moves.turned) {
            return {
                asked: {
                    leaves: leavesOf(input),
                    mac: machine.system === macOS,
                    place,
                    waits: waits(input),
                },
                lacks: (asked) => lacking({ comesBack, fleet, memory, moves, places }, asked),
                machine,
            };
        }
    }
}

// value: a machine that may start, and why it has no room now, none when it has; it changes nothing.
export async function candidate(
    context: Context,
    rooms: Rooms,
    input: Starting,
): Promise<{ readonly lacks: FailureError | undefined; readonly machine: Machine }> {
    const { asked, lacks, machine } = await looked(context, rooms, input);
    return { lacks: lacks(asked), machine };
}

// value: a machine that starts, and what gives its room back once its start ended, whether it runs or not.
export type Entered = { readonly over: () => void; readonly started: Machine };

// invariant: a start holds its room from the moment it is found, with nothing awaited between the two, so of two
// starts asked at once one alone takes the last of it. One not told to wait never stands in line, nor waits for it.
export async function entered(context: Context, rooms: Rooms, input: Starting): Promise<Entered> {
    const moves = movesOf(rooms.host);
    const { asked, lacks, machine } = await looked(context, rooms, input);
    const refusal = lacks(asked);
    if (!asked.waits) {
        if (refusal !== undefined) {
            throw refusal;
        }
        return { over: moves.hold(asked.place), started: start(machine) };
    }
    const leave = moves.queue(asked);
    try {
        if (refusal === undefined && first(moves, asked, lacks) === undefined) {
            return { over: moves.hold(asked.place), started: start(machine) };
        }
        return await waited(context, { ...rooms, input, moves, waiter: asked });
    } finally {
        leave();
    }
}

// value: the start in line before this one that has room now, which goes first; none when none has.
function first(moves: Moves, waiter: Waiter, lacks: Look['lacks']): undefined | Waiter {
    return moves.ahead(waiter).find((one) => lacks(one) === undefined);
}

type Waiting = Rooms & {
    readonly input: Starting;
    readonly moves: Moves;
    readonly waiter: Waiter;
};

// invariant: a start that waits lends what it holds of the engine, so the machine it waits for can be stopped, and
// keeps its own machine. It stops nothing by itself, and leaves the line when it is cancelled or the engine ends.
async function waited(context: Context, given: Waiting): Promise<Entered> {
    const found: { entered?: Entered } = {};
    try {
        return await besideOf(context)(async () => {
            found.entered = await inLine(context, given);
            return found.entered;
        });
    } catch (error) {
        found.entered?.over();
        throw error;
    }
}

async function inLine(context: Context, given: Waiting): Promise<Entered> {
    const { input, moves, waiter } = given;
    let told = '';
    for (;;) {
        const changed = moves.changed();
        const { asked, lacks, machine } = await looked(context, given, {
            ...input,
            name: waiter.place.id,
        });
        const { place } = asked;
        waiter.place = place;
        const before = first(moves, waiter, lacks);
        const refusal =
            lacks(waiter) ??
            (before && noMemory.of(`${place.name}: ${before.place.name} goes first`));
        if (context.signal.aborted) {
            throw refusal ?? noMemory.of(`${place.name}: it waits no more`);
        }
        if (refusal === undefined) {
            return { over: moves.hold(place), started: start(machine) };
        }
        if (refusal.subject !== told) {
            told = refusal.subject;
            progressOf(context).step(`wait for room: ${told}`);
        }
        await slept(context, changed);
    }
}

// value: a wait that ends with what is given, with the beat or with the context, whichever comes first.
async function slept(context: Context, until: Promise<void>): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const wake = (): void => {
        resolve(undefined);
    };
    const timer = setTimeout(wake, beat);
    context.signal.addEventListener('abort', wake, { once: true });
    if (context.signal.aborted) {
        wake();
    }
    try {
        await Promise.race([until, promise]);
    } finally {
        clearTimeout(timer);
        context.signal.removeEventListener('abort', wake);
    }
}
