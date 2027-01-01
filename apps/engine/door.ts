import type { Core } from '@spwn/core/engine/engine';
import { Crowded } from '@spwn/core/engine/engine/contract';
import { missing } from '@spwn/core/engine/engine/contract/scoped';
import type { Handler } from '@spwn/core/kernel/call/call';
import { calledBy, callingAs } from '@spwn/core/kernel/call/caller';
import type { Caller } from '@spwn/core/kernel/call/caller';
import { encoder } from '@spwn/core/kernel/command/lines';
import { serve, toldLine } from '@spwn/core/kernel/command/wire';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { writeFor } from './quiet.ts';
import { closedOn } from './serve.ts';
import type { Logged } from './serve.ts';

type Doors = NonNullable<Core['doors']>;
type Inward = Parameters<Parameters<Doors>[1]>[1];

// value: the most one machine has of the engine: the bytes of what it asks on a connection, the calls at once and how
// many of them watch, its connections open, the connections and the calls of a second, with a few seconds of each saved,
// and how long a connection may ask nothing. `alive` is how often a call that runs says it still does. In milliseconds.
export const most = {
    alive: 5000,
    bytes: 64 * 1024,
    calls: 16,
    callsEach: 20,
    connections: 32,
    connectionsEach: 100,
    saved: 2,
    silent: 10_000,
    watches: 8,
};

type Most = typeof most;

// value: what a machine has left of a rate, as it stood at a moment.
type Rate = { at: number; left: number };

type Machine = {
    calls: number;
    connections: number;
    readonly rates: { readonly calls: Rate; readonly connections: Rate };
    told: boolean;
    watches: number;
};

const waits = new Crowded('wait for what this machine already asked to end, then ask again');
const alive = encoder.encode(`${toldLine({ kind: 'none' })}\n`);
const newline = 0x0a;
const space = 0x20;

// value: whether one more fits the rate, which it then takes.
function taken(rate: Rate, each: number, saved: number, now: number): boolean {
    const passed = Math.max(now - rate.at, 0) / 1000;
    rate.left = Math.min(each * saved, rate.left + passed * each);
    rate.at = now;
    if (rate.left < 1) {
        return false;
    }
    rate.left -= 1;
    return true;
}

// invariant: a connection that has not asked a whole line in time is closed, and so is one that sends past what it may,
// its words and all that follows them counted together. Once it asked, the engine says it is alive until `done`, so the
// machine tells a long call from a Mac that is gone.
function attended(connection: Inward, { alive: every, bytes, silent }: Most) {
    let left = bytes;
    let begun = false;
    let beating: NodeJS.Timeout | undefined;
    const waiting = setTimeout(connection.close, silent);
    const asked = (chunk: Uint8Array): boolean => {
        for (const byte of chunk) {
            if (byte === newline && begun) {
                return true;
            }
            begun ||= byte > space;
        }
        return false;
    };
    const read = async (): Promise<Uint8Array | undefined> => {
        const chunk = await connection.read();
        left -= chunk?.length ?? 0;
        if (chunk === undefined || left < 0) {
            connection.close();
            return undefined;
        }
        if (beating === undefined && asked(chunk)) {
            clearTimeout(waiting);
            beating = setInterval(() => {
                connection.write(alive);
            }, every);
        }
        return chunk;
    };
    const done = (): void => {
        clearTimeout(waiting);
        clearInterval(beating);
        connection.close();
    };
    return { connection: { ...connection, read }, done };
}

// invariant: a machine only looks through its door, whatever scope its owner stored for it: a call that needs more is
// refused in the words of the gate, before the gate. One no scope opens is the gate's to refuse, and so is all the rest.
function viewed(handler: Handler): Handler {
    return {
        invoke: async (context, raw, each) => {
            const { name, scope } = handler.meta();
            const caller = calledBy(context);
            if (typeof scope === 'object' && scope.needs !== 'machines:view') {
                throw missing(name, caller?.id ?? '', scope.needs);
            }
            return await handler.invoke(context, raw, each);
        },
        meta: () => handler.meta(),
    };
}

// invariant: each connection of a machine is one call, asked as the machine the engine itself read on this Mac, through
// the same guarded calls as the owner's. What one machine holds is counted for it alone, by its creation, across its
// doors: past it, it is refused, and neither the owner nor another machine waits for it.
export class Door {
    readonly #handlers: readonly Handler[];
    readonly #logged: Logged;
    readonly #machines = new Map<string, Machine>();
    readonly #most: Most;

    constructor(calls: readonly Handler[], logged: Logged, asked: Most = most) {
        this.#logged = logged;
        this.#most = asked;
        this.#handlers = calls.map((handler) => this.#counted(viewed(handler)));
    }

    readonly answer = (context: Context, connection: Inward, caller: Caller): void => {
        const machine = this.#machine(caller.creation);
        const { connections, connectionsEach, saved } = this.#most;
        if (
            machine.connections >= connections ||
            !taken(machine.rates.connections, connectionsEach, saved, this.#logged.now())
        ) {
            this.#refused(machine, caller, 'opens more connections than it may');
            connection.close();
            return;
        }
        machine.connections += 1;
        void this.#served(context, connection, { caller, machine });
    };

    async #served(
        context: Context,
        connection: Inward,
        { caller, machine }: { readonly caller: Caller; readonly machine: Machine },
    ): Promise<void> {
        const one = attended(connection, this.#most);
        const unwatch = closedOn(context, connection.close);
        try {
            await serve(callingAs(context, caller), one.connection, this.#handlers);
        } catch {
            return;
        } finally {
            unwatch();
            one.done();
            machine.connections -= 1;
            machine.told &&= machine.connections > 0;
        }
    }

    #counted(handler: Handler): Handler {
        return {
            invoke: async (context, raw, each) => {
                const caller = calledBy(context) ?? { creation: '', id: '' };
                const machine = this.#machine(caller.creation);
                const { calls, callsEach, saved, watches } = this.#most;
                const { follows, watch } = handler.meta();
                const watching = watch || follows ? 1 : 0;
                if (
                    machine.calls >= calls ||
                    machine.watches + watching > watches ||
                    !taken(machine.rates.calls, callsEach, saved, this.#logged.now())
                ) {
                    this.#refused(machine, caller, 'asks more at once than it may');
                    throw waits.of(caller.id);
                }
                machine.calls += 1;
                machine.watches += watching;
                try {
                    return await handler.invoke(context, raw, each);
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
        const { callsEach, connectionsEach, saved } = this.#most;
        for (const [one, { connections, rates }] of this.#machines) {
            if (connections === 0 && now - rates.connections.at > saved * 1000) {
                this.#machines.delete(one);
            }
        }
        const found = this.#machines.get(creation) ?? {
            calls: 0,
            connections: 0,
            rates: {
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
