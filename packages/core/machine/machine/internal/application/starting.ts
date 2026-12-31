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
import { cramped } from '../domain/holders.ts';
import type { Holder } from '../domain/holders.ts';
import { macOS, roomless, start } from '../domain/machine.ts';
import type { Machine } from '../domain/machine.ts';
import { called } from '../domain/name.ts';
import type { Host } from './gateway/host.ts';
import { Moves } from './moves.ts';
import type { Waiter } from './moves.ts';
import { hosting } from './shown.ts';

// value: how a start is asked: by whom it names, and, for one its owner asks, whether it waits.
export type Starting = Partial<StartInput> & Pick<StartInput, 'name'>;

// value: how often a start that waits looks again, in milliseconds, for a machine that stopped by itself.
const beat = 5000;

const movesOf = (host: Host): Moves => host.moves ?? new Moves();

// value: the machine a start names, as it stands now, what it needs, and why something as big has no room beside the
// others now, none when it has.
type Look = {
    readonly lacks: (place: Holder, mac: boolean) => FailureError | undefined;
    readonly machine: Machine;
    readonly place: Holder;
};

// value: a machine with the memory it is given now; one whose size does not answer holds what nobody knows.
export async function placeOf(context: Context, host: Host, machine: Machine): Promise<Holder> {
    const { id, name } = machine;
    const sized = await host.sized(context, id).catch(() => undefined);
    return { id, name, size: sized?.memory };
}

// invariant: a machine that runs or starts as it is judged counts. One whose start began or ended since the reading may
// be in neither, or in one too many, so the machines are read again.
async function looked(context: Context, host: Host, moves: Moves, name: string): Promise<Look> {
    const wanted = called(name);
    for (;;) {
        const { turned } = moves;
        const fleet = await hosting(wanted, host.machines(context));
        const machine = acted(fleet, wanted);
        recordTarget(context, startCall.name, machine.name);
        start(machine);
        const others = fleet.filter((one) => one.id !== machine.id && one.state === 'running');
        const [memory, place, ...running] = await Promise.all([
            host.memory?.(context),
            placeOf(context, host, machine),
            ...others.map(async (one) => await placeOf(context, host, one)),
        ]);
        if (turned === moves.turned) {
            return {
                lacks: (asked, mac) => {
                    const holders = new Map(
                        [...running, ...moves.starting()]
                            .filter((one) => one.id !== asked.id)
                            .map((one) => [one.id, one]),
                    );
                    return (
                        roomless(
                            fleet,
                            { id: asked.id, name: asked.name, system: mac ? macOS : '' },
                            (id) => moves.has(id),
                        ) ?? cramped(memory, asked, [...holders.values()])
                    );
                },
                machine,
                place,
            };
        }
    }
}

// value: a machine that may start, and why it has no room now, none when it has; it changes nothing.
export async function candidate(
    context: Context,
    host: Host,
    name: string,
): Promise<{ readonly lacks: FailureError | undefined; readonly machine: Machine }> {
    const { lacks, machine, place } = await looked(context, host, movesOf(host), name);
    return { lacks: lacks(place, machine.system === macOS), machine };
}

// value: a machine that starts, and what gives its room back once its start ended, whether it runs or not.
export type Entered = { readonly over: () => void; readonly started: Machine };

// invariant: a start holds its room from the moment it is found, with nothing awaited between the two, so of two
// starts asked at once one alone takes the last of it. One not told to wait never stands in line, nor waits for it.
export async function entered(context: Context, host: Host, input: Starting): Promise<Entered> {
    const moves = movesOf(host);
    const { lacks, machine, place } = await looked(context, host, moves, input.name);
    const mac = machine.system === macOS;
    const refusal = lacks(place, mac);
    const waiter: Waiter = { last: input.last === 'true', mac, place };
    const isWaiting = waits(input);
    if (!isWaiting && refusal !== undefined) {
        throw refusal;
    }
    const leave = isWaiting ? moves.queue(waiter) : undefined;
    try {
        if (refusal === undefined && first(moves, waiter, lacks) === undefined) {
            return { over: moves.hold(place), started: start(machine) };
        }
        return await waited(context, { host, moves, waiter });
    } finally {
        leave?.();
    }
}

// value: the start in line before this one that has room now, which goes first; none when none has.
function first(moves: Moves, waiter: Waiter, lacks: Look['lacks']): undefined | Waiter {
    return moves.ahead(waiter).find((one) => lacks(one.place, one.mac) === undefined);
}

// invariant: a start that waits lends what it holds of the engine, so the machine it waits for can be stopped, and
// keeps its own machine. It stops nothing by itself, and leaves the line when it is cancelled or the engine ends.
async function waited(
    context: Context,
    given: { readonly host: Host; readonly moves: Moves; readonly waiter: Waiter },
): Promise<Entered> {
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

async function inLine(
    context: Context,
    {
        host,
        moves,
        waiter,
    }: { readonly host: Host; readonly moves: Moves; readonly waiter: Waiter },
): Promise<Entered> {
    let told = '';
    for (;;) {
        const changed = moves.changed();
        const { lacks, machine, place } = await looked(context, host, moves, waiter.place.id);
        waiter.place = place;
        const before = first(moves, waiter, lacks);
        const refusal =
            lacks(place, waiter.mac) ??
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
