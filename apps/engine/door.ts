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
import type { Inward } from './carried.ts';
import { given } from './held.ts';
import { writeFor } from './quiet.ts';
import { closedOn, tracked } from './serve.ts';
import type { Logged } from './serve.ts';
import type { Sessions } from './session.ts';

type Doors = NonNullable<Core['doors']>;
type Way = Parameters<Parameters<Doors>[1]>[3];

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
type Given = Logged & Pick<Bound, 'wait'>;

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

// value: the calls judged by the scope its owner gave a machine; every other may only look.
const used = ['machines.cp', 'machines.exec', 'machines.logs', 'machines.ssh'];

// invariant: the disk a machine names by a path alone is its own: each end of its copy that is one is that machine's,
// so none is ever a path of the Mac.
function itsOwn(name: string, raw: string, { id }: Caller): string {
    if (name !== 'machines.cp') {
        return raw;
    }
    const words: Record<string, unknown> = { ...given(raw) };
    for (const end of ['source', 'destination']) {
        const path = words[end];
        if (typeof path === 'string' && path.startsWith('/')) {
            words[end] = `${id}:${path}`;
        }
    }
    return JSON.stringify(words);
}

// invariant: a connection that has not asked a whole line in time is closed, and so is one that sends past what it may,
// its words and all that follows them counted together. Once it asked, the engine says it is alive until `done`, so the
// machine tells a long call from a Mac that is gone.
function attended(connection: Inward, { alive: every, bytes, silent }: Most, wait: Given['wait']) {
    let left = bytes;
    let begun = false;
    const spoke = new AbortController();
    const over = new AbortController();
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
            !taken(machine.rates.connections, connectionsEach, saved, this.#logged.now())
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
            await this.#answered(context, connection, way);
        } catch {
            return;
        } finally {
            unwatch();
            connection.close();
            machine.connections -= 1;
            machine.told &&= machine.connections > 0;
        }
    }

    async #answered(context: Context, connection: Inward, way: Way): Promise<void> {
        if (way === 'agent') {
            await this.#sessions?.agent(context, connection);
            return;
        }
        if (way === 'pipe') {
            await this.#sessions?.pipe(context, connection, (handler) => this.#counted(handler));
            return;
        }
        const one = attended(connection, this.#most, this.#logged.wait);
        tracked(this.#running, one.timed);
        try {
            await serve(context, one.connection, this.#handlers);
        } finally {
            one.done();
        }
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
                    !taken(machine.rates.calls, callsEach, saved, this.#logged.now())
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
