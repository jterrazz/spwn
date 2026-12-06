import { interrupted } from '@spwn/core/engine/engine/contract';
import {
    uncancellable,
    unknownOperation,
    unmeasured,
} from '@spwn/core/engine/engine/contract/operations';
import type { Operation, Target } from '@spwn/core/engine/engine/contract/operations';
import type { Measure } from '@spwn/core/kernel/call/progress';
import { from } from '@spwn/core/kernel/failure/mode';

import { measuredBy, stepsEnded, withStep } from './stepped.ts';

export type { Operation } from '@spwn/core/engine/engine/contract/operations';

// value: the memory's store `engine.operations`, as the registry reads and writes it: every operation it keeps, one
// written whole by its id, and one let go by its id.
export type Kept = {
    readonly all: () => Promise<readonly Operation[]>;
    readonly drop: (id: string) => Promise<void>;
    readonly put: (operation: Operation) => Promise<void>;
};

// value: a store read through what `read` answers when it is asked, none reading nothing and keeping nothing: the
// memory's store, handed once the composition gave the memory.
export function deferred(read: () => Kept | undefined): Kept {
    return {
        all: async () => (await read()?.all()) ?? [],
        drop: async (id) => {
            await read()?.drop(id);
        },
        put: async (one) => {
            await read()?.put(one);
        },
    };
}

// value: how many operations the registry keeps, the most recent, and for how long one that ended is kept: the last
// 100, or the last 7 days (LONG-ACTIONS section 3.3).
export const most = 100;
export const week = 7 * 24 * 60 * 60 * 1000;

// value: the states of an operation that has not ended.
export const unended = new Set<Operation['state']>(['cancelling', 'queued', 'running']);

// value: the calls whose operation can be cancelled while it runs (LONG-ACTIONS section 3.4): a fetch, whose child is
// killed and its guest removed, and a make, which takes its record back.
const cancellable = new Set(['images.update', 'machines.create']);

// value: why an operation's work ended: it returned, it threw, it threw once a cancel was asked, or it threw because
// the engine ended under it.
export type End =
    | { readonly by: 'engine' | 'work'; readonly error: unknown; readonly kind: 'threw' }
    | { readonly kind: 'returned' };

// value: bytes written in hexadecimal, two digits each.
function hexOf(bytes: Uint8Array): string {
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// value: the randomness the shipped engine draws from its kernel; an engine handed none numbers its operations in the
// order they are asked, as a proof's world asks for.
export type Random = (count: number) => Uint8Array;

// value: what an operation is called in the window, from its call and its target alone.
function labelOf(call: string, target: Target): string {
    const doing: Readonly<Record<string, string>> = {
        'images.update': 'Fetching',
        'machines.create': 'Making',
    };
    const unnamed = target.kind === 'machine' ? 'a new machine' : 'every image';
    const named = target.name === '' ? unnamed : target.name;
    return `${doing[call] ?? call} ${named}`;
}

// invariant: what is told an operation's watcher never changes the operation: a teller that throws, a connection
// whose asker hung up among them, is passed over.
export function toldTo(tell: (operation: Operation) => void, operation: Operation): void {
    try {
        tell(operation);
    } catch {
        return;
    }
}

// invariant: the state an operation ends in: `done` when its work returned; `cancelled` only when it threw once its
// cancel was asked; `interrupted` when it threw because the engine ended; `failed` otherwise, with its code. A cancel
// asked of a work that then returned changes nothing: what was made reads `done`.
function endedAs(one: Operation, end: End, ended: number): Operation {
    if (end.kind === 'returned') {
        return { ...one, ended, state: 'done', steps: stepsEnded(one.steps, 'done') };
    }
    const steps = stepsEnded(one.steps, 'failed');
    if (end.by === 'engine' || from(end.error).mode.code === interrupted.code) {
        return { ...one, ended, state: 'interrupted', steps };
    }
    if (one.state === 'cancelling') {
        return { ...one, ended, state: 'cancelled', steps };
    }
    return { ...one, ended, failure: from(end.error).mode.code, state: 'failed', steps };
}

// invariant: one registry of the operations of one engine: each registered with a random id once its word is given,
// each change told to every watcher and written to the store, in order, and never its answer. An operation the store
// holds unended when the engine opens reads `interrupted`, ended at that moment. The registry keeps the last 100, and
// lets go of one that ended more than 7 days ago, in the store too.
export class Operations {
    readonly #cancels = new Map<string, () => void>();
    readonly #held = new Map<string, Operation>();
    readonly #kept: Kept | undefined;
    readonly #now: () => number;
    readonly #random: Random | undefined;
    readonly #watchers = new Set<(operation: Operation) => void>();
    #asked = 0;
    #writing: Promise<void> = Promise.resolve();

    constructor(asked: {
        readonly kept?: Kept | undefined;
        readonly now: () => number;
        readonly random?: Random | undefined;
    }) {
        this.#kept = asked.kept;
        this.#now = asked.now;
        this.#random = asked.random;
    }

    // invariant: an id is never one the registry holds, one an engine before it left in the store among them.
    #id(): string {
        for (;;) {
            this.#asked += 1;
            const id =
                this.#random === undefined
                    ? this.#asked.toString(16).padStart(32, '0')
                    : hexOf(this.#random(16));
            if (!this.#held.has(id)) {
                return id;
            }
        }
    }

    async opened(say: (operation: Operation) => void): Promise<void> {
        const all = (await this.#kept?.all()) ?? [];
        const ordered = all.toSorted((one, other) => one.started - other.started);
        for (const one of ordered) {
            if (unended.has(one.state)) {
                const stopped: Operation = { ...one, ended: this.#now(), state: 'interrupted' };
                this.#changed(stopped);
                say(stopped);
            } else {
                this.#held.set(one.id, one);
            }
        }
        this.#pruned();
        await this.written();
    }

    list(): readonly Operation[] {
        return [...this.#held.values()];
    }

    find(id: string): Operation {
        const found = this.#held.get(id);
        if (found === undefined) {
            throw unknownOperation.of(id);
        }
        return found;
    }

    reserved(): string {
        return this.#id();
    }

    begun(asked: {
        readonly call: string;
        readonly cancel: () => void;
        readonly id?: string | undefined;
        readonly target: Target;
    }): Operation {
        const { call, target } = asked;
        const begun: Operation = {
            by: 'owner',
            call,
            cancellable: cancellable.has(call),
            id: asked.id ?? this.#id(),
            label: labelOf(call, target),
            started: this.#now(),
            state: 'queued',
            steps: [],
            target,
        };
        this.#cancels.set(begun.id, asked.cancel);
        this.#changed(begun);
        return begun;
    }

    // invariant: an operation registered before its claim named its machine takes the id the claim took as its target,
    // and the label that says it, once, while it has not ended (LA-L4 read finding 5).
    claimed(id: string, target: Target): Operation | undefined {
        const one = this.#held.get(id);
        if (one === undefined || !unended.has(one.state)) {
            return undefined;
        }
        const named: Operation = { ...one, label: labelOf(one.call, target), target };
        this.#changed(named);
        return named;
    }

    // invariant: an operation refused before its claim named its machine was never the owner's make: its watchers are
    // told it failed, with its code, then the registry and the store keep nothing of it (LA-L4 finding 1's ruling).
    withdrawn(id: string, error: unknown): void {
        const one = this.#held.get(id);
        this.#cancels.delete(id);
        if (one === undefined) {
            return;
        }
        this.#told(endedAs(one, { by: 'work', error, kind: 'threw' }, this.#now()));
        this.#held.delete(id);
        this.#wrote(async (kept) => {
            await kept.drop(id);
        });
    }

    running(id: string): void {
        const one = this.#held.get(id);
        if (one?.state === 'queued') {
            this.#changed({ ...one, state: 'running' });
        }
    }

    // invariant: an operation that ended begins no step, and takes no measure since its end ended its running step; a
    // measure is told to the watchers and never written to the store (JUDGEMENT-2026-12-05 section 1.4: the store
    // never keeps a measure).
    stepped(id: string, name: string): void {
        const one = this.#held.get(id);
        if (one !== undefined && unended.has(one.state)) {
            this.#changed(withStep(one, name));
        }
    }

    measured(id: string, measure: Measure): void {
        const one = this.#held.get(id);
        const changed = one === undefined ? undefined : measuredBy(one, measure);
        if (changed !== undefined) {
            this.#told(changed);
        }
    }

    ended(id: string, end: End): Operation | undefined {
        const one = this.#held.get(id);
        this.#cancels.delete(id);
        if (one === undefined) {
            return undefined;
        }
        const ended = endedAs(one, end, this.#now());
        this.#changed(ended);
        return ended;
    }

    cancel(id: string): Operation {
        const one = this.find(id);
        const cancel = this.#cancels.get(id);
        if (cancel === undefined || !one.cancellable || !unended.has(one.state)) {
            throw uncancellable.of(id);
        }
        const cancelling: Operation = { ...one, state: 'cancelling' };
        this.#changed(cancelling);
        cancel();
        return cancelling;
    }

    // invariant: a watcher is told each change from the moment it watches until it lets go.
    watched(tell: (operation: Operation) => void): () => void {
        this.#watchers.add(tell);
        return () => {
            this.#watchers.delete(tell);
        };
    }

    async written(): Promise<void> {
        await this.#writing;
    }

    #changed(operation: Operation): void {
        this.#told(operation);
        this.#wrote(async (kept) => {
            await kept.put(unmeasured(operation));
        });
        this.#pruned();
    }

    #told(operation: Operation): void {
        this.#held.delete(operation.id);
        this.#held.set(operation.id, operation);
        for (const tell of this.#watchers) {
            toldTo(tell, operation);
        }
    }

    #pruned(): void {
        const since = this.#now() - week;
        for (const one of this.#held.values()) {
            const over = this.#held.size > most || (one.ended ?? one.started) < since;
            if (over && !unended.has(one.state)) {
                this.#held.delete(one.id);
                this.#wrote(async (kept) => {
                    await kept.drop(one.id);
                });
            }
        }
    }

    // invariant: the store is written in the order of the changes, one write at a time, and a write it refuses is
    // passed over: the registry in memory stays what the engine answers from.
    #wrote(write: (kept: Kept) => Promise<void>): void {
        const kept = this.#kept;
        if (kept === undefined) {
            return;
        }
        const before = this.#writing;
        this.#writing = (async () => {
            await before;
            try {
                await write(kept);
            } catch {
                return;
            }
        })();
    }
}
