import type { Core } from '@spwn/core/engine/engine';
import { Crowded } from '@spwn/core/engine/engine/contract';
import { lookingOnly } from '@spwn/core/engine/engine/contract/scoped';
import type { Handler } from '@spwn/core/kernel/call/call';
import { calledBy, callingAs } from '@spwn/core/kernel/call/caller';
import type { Caller } from '@spwn/core/kernel/call/caller';
import { encoder } from '@spwn/core/kernel/command/lines';
import { serve, toldLine } from '@spwn/core/kernel/command/wire';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Bound } from './bounded.ts';
import { within } from './carried.ts';
import type { Fits, Inward } from './carried.ts';
import { itsOwn, used } from './own.ts';
import { writeFor } from './quiet.ts';
import { closedOn, tracked } from './serve.ts';
import type { Logged } from './serve.ts';
import type { Sessions } from './session.ts';

type Doors = NonNullable<Core['doors']>;
type Way = Parameters<Parameters<Doors>[1]>[3];

// value: the most one machine has of the engine: the bytes of what it asks on a connection, the calls at once and how
// many of them watch, its connections open, the bytes, the connections and the calls of a second, with a few seconds of
// each saved, and how long a connection may ask nothing. `alive` is how often a call that runs says it still does. In
// milliseconds.
export const most = {
    alive: 5000,
    bytes: 64 * 1024,
    bytesEach: 256 * 1024,
    calls: 16,
    callsEach: 20,
    connections: 32,
    connectionsEach: 100,
    saved: 2,
    silent: 10_000,
    watches: 8,
};

type Most = typeof most;
type Given = Logged & Pick<Bound, 'wait'>;

// value: what a machine has left of a rate, as it stood at a moment.
type Rate = { at: number; left: number };

type Machine = {
    calls: number;
    connections: number;
    readonly rates: { readonly bytes: Rate; readonly calls: Rate; readonly connections: Rate };
    told: boolean;
    watches: number;
};

const waits = new Crowded('wait for what this machine already asked to end, then ask again');
const alive = encoder.encode(`${toldLine({ kind: 'none' })}\n`);
const newline = 0x0a;

// value: the first and the last of the letters a line may begin with: a mark of byte order says nothing.
const space = 0x20;
const last = 0x7e;

// value: what one may have a second, and how many seconds of it are saved.
type Each = { readonly each: number; readonly saved: number };

// value: whether as many as said fit the rate, one when nothing is said, which it then takes.
function taken(rate: Rate, { each, saved }: Each, now: number, size = 1): boolean {
    const passed = Math.max(now - rate.at, 0) / 1000;
    rate.left = Math.min(each * saved, rate.left + passed * each);
    rate.at = now;
    if (rate.left < size) {
        return false;
    }
    rate.left -= size;
    return true;
}

// invariant: a connection that has not asked a whole line in time is closed, and so is one that sends past what it may,
// its words and all that follows them counted together, or past what its machine may in a second, `fits` says. Once it
// asked, the engine says it is alive until `done`, so the machine tells a long call from a Mac that is gone.
function attended(
    connection: Inward,
    { alive: every, bytes, silent }: Most,
    { fits, wait }: { readonly fits: Fits; readonly wait: Given['wait'] },
) {
    let left = bytes;
    let begun = false;
    const spoke = new AbortController();
    const over = new AbortController();
    const asked = (chunk: Uint8Array): boolean => {
        for (const byte of chunk) {
            if (byte === newline && begun) {
                return true;
            }
            begun ||= byte > space && byte <= last;
        }
        return false;
    };
    const read = async (): Promise<Uint8Array | undefined> => {
        const chunk = await connection.read();
        left -= chunk?.length ?? 0;
        if (chunk === undefined || left < 0 || !fits(chunk.length)) {
            connection.close();
            return undefined;
        }
        if (!spoke.signal.aborted && asked(chunk)) {
            spoke.abort();
        }
        return chunk;
    };
    const timed = async (): Promise<void> => {
        await wait(silent, spoke.signal);
        if (!spoke.signal.aborted) {
            connection.close();
            return;
        }
        while (!over.signal.aborted) {
            await wait(every, over.signal);
            if (!over.signal.aborted) {
                connection.write(alive);
            }
        }
    };
    const done = (): void => {
        over.abort();
        spoke.abort();
        connection.close();
    };
    return { connection: { ...connection, read }, done, timed };
}

// invariant: each connection of a machine is one call, asked as the machine the engine itself read on this Mac, through
// the same guarded calls as the owner's, and which may only look but for the calls `used` names, whatever scope its owner
// stored for it: the gate refuses the rest. A session and the agent that signs its login come by their own sockets
// (`session.ts`), and are counted as the rest is. What one machine holds is counted for it alone, by its creation, across its
// doors: past it, it is refused, and neither the owner nor another machine waits for it.
export class Door {
    readonly #handlers: readonly Handler[];
    readonly #logged: Given;
    readonly #machines = new Map<string, Machine>();
    readonly #most: Most;
    readonly #running = new Set<Promise<void>>();
    readonly #sessions: Sessions | undefined;

    constructor(
        calls: readonly Handler[],
        logged: Given & { readonly sessions?: Sessions | undefined },
        asked: Most = most,
    ) {
        this.#logged = logged;
        this.#most = asked;
        this.#sessions = logged.sessions;
        this.#handlers = calls.map((handler) => this.#counted(handler));
    }

    // value: begins to answer at the doors of the machines, when the engine has any.
    readonly begin = (context: Context, doors: Doors | undefined): void => {
        tracked(this.#running, async () => {
            await doors?.(context, this.answer);
        });
    };

    readonly answer = (context: Context, connection: Inward, caller: Caller, way: Way): void => {
        const machine = this.#machine(caller.creation);
        const { connections, connectionsEach, saved } = this.#most;
        if (
            machine.connections >= connections ||
            !taken(machine.rates.connections, { each: connectionsEach, saved }, this.#logged.now())
        ) {
            this.#refused(machine, caller, 'opens more connections than it may');
            connection.close();
            return;
        }
        machine.connections += 1;
        tracked(this.#running, async () => {
            await this.#served(callingAs(lookingOnly(context, used), caller), connection, {
                machine,
                way,
            });
        });
    };

    async #served(
        context: Context,
        connection: Inward,
        { machine, way }: { readonly machine: Machine; readonly way: Way },
    ): Promise<void> {
        const unwatch = closedOn(context, connection.close);
        try {
            await this.#answered(context, connection, { machine, way });
        } catch {
            return;
        } finally {
            unwatch();
            connection.close();
            machine.connections -= 1;
            machine.told &&= machine.connections > 0;
        }
    }

    async #answered(
        context: Context,
        connection: Inward,
        { machine, way }: { readonly machine: Machine; readonly way: Way },
    ): Promise<void> {
        if (way === 'pipe') {
            await this.#sessions?.pipe(context, connection, (handler) => this.#counted(handler));
            return;
        }
        const fits = this.#fitting(context, machine);
        if (way === 'agent') {
            await this.#sessions?.agent(context, { ...connection, read: within(connection, fits) });
            return;
        }
        const one = attended(connection, this.#most, { fits, wait: this.#logged.wait });
        tracked(this.#running, one.timed);
        try {
            await serve(context, one.connection, this.#handlers);
        } finally {
            one.done();
        }
    }

    // value: whether the bytes a machine sent fit what it may send in a second, its sessions apart.
    #fitting(context: Context, machine: Machine): Fits {
        const { bytesEach: each, saved } = this.#most;
        return (size) => {
            const fit = taken(machine.rates.bytes, { each, saved }, this.#logged.now(), size);
            const caller = calledBy(context);
            if (!fit && caller !== undefined) {
                this.#refused(machine, caller, 'sends more than it may');
            }
            return fit;
        };
    }

    #counted(handler: Handler): Handler {
        return {
            invoke: async (context, raw, each) => {
                const caller = calledBy(context) ?? { creation: '', id: '' };
                const machine = this.#machine(caller.creation);
                const { calls, callsEach, saved, watches } = this.#most;
                const { follows, name, watch } = handler.meta();
                const watching = watch || follows ? 1 : 0;
                if (
                    machine.calls >= calls ||
                    machine.watches + watching > watches ||
                    !taken(machine.rates.calls, { each: callsEach, saved }, this.#logged.now())
                ) {
                    this.#refused(machine, caller, 'asks more at once than it may');
                    throw waits.of(caller.id);
                }
                machine.calls += 1;
                machine.watches += watching;
                try {
                    return await handler.invoke(context, itsOwn(name, raw, caller), each);
                } finally {
                    machine.calls -= 1;
                    machine.watches -= watching;
                }
            },
            meta: () => handler.meta(),
        };
    }

    // value: what a machine holds now; those that hold nothing and have their rates whole again are forgotten.
    #machine(creation: string): Machine {
        const now = this.#logged.now();
        const { bytesEach, callsEach, connectionsEach, saved } = this.#most;
        for (const [one, { connections, rates }] of this.#machines) {
            if (connections === 0 && now - rates.connections.at > saved * 1000) {
                this.#machines.delete(one);
            }
        }
        const found = this.#machines.get(creation) ?? {
            calls: 0,
            connections: 0,
            rates: {
                bytes: { at: now, left: bytesEach * saved },
                calls: { at: now, left: callsEach * saved },
                connections: { at: now, left: connectionsEach * saved },
            },
            told: false,
            watches: 0,
        };
        this.#machines.set(creation, found);
        return found;
    }

    #refused(machine: Machine, caller: Caller, why: string): void {
        if (!machine.told) {
            machine.told = true;
            writeFor(caller, this.#logged, { about: 'engine', says: `${caller.id} ${why}` });
        }
    }
}
