import {
    operationsCancelOf,
    operationsFollowOf,
    operationsListOf,
    operationsWatchOf,
    uncancellable,
    unknownOperation,
} from '@spwn/core/engine/engine/contract/operations';
import type { Operation, Target } from '@spwn/core/engine/engine/contract/operations';
import { bind, bindFollow, bindWatch, isPlanning } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { operating } from '@spwn/core/kernel/command/wire';
import { isGiven, isNamed } from '@spwn/core/kernel/confirmation/confirmation';
import { value, withCancel, withValue } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import { given } from './held.ts';
import type { Given, Key } from './held.ts';

export type { Operation, Target } from '@spwn/core/engine/engine/contract/operations';

// value: the memory's store `operations`, as the registry reads and writes it: every operation it keeps, and one
// written whole by its id.
export type Kept = {
    readonly all: () => Promise<readonly Operation[]>;
    readonly put: (operation: Operation) => Promise<void>;
};

// value: how many operations the registry keeps, the most recent (LONG-ACTIONS section 3.3).
const most = 100;

const unended = new Set<Operation['state']>(['cancelling', 'queued', 'running']);

function randomId(): string {
    return [...crypto.getRandomValues(new Uint8Array(16))]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
}

// invariant: one registry of the operations of one engine: each registered with a random id once its word is given,
// each change told to every watcher and written to the store, in order, and never its answer. An operation the store
// holds unended when the engine opens reads `interrupted`, ended at that moment.
export class Operations {
    readonly #cancels = new Map<string, () => void>();
    readonly #held = new Map<string, Operation>();
    readonly #kept: Kept | undefined;
    readonly #now: () => number;
    readonly #watchers = new Set<(operation: Operation) => void>();
    #writing: Promise<void> = Promise.resolve();

    constructor(asked: { readonly kept?: Kept | undefined; readonly now: () => number }) {
        this.#kept = asked.kept;
        this.#now = asked.now;
    }

    async opened(told: (call: string) => void): Promise<number> {
        const all = (await this.#kept?.all()) ?? [];
        let interrupted = 0;
        for (const one of all.slice(-most)) {
            if (unended.has(one.state)) {
                interrupted += 1;
                this.#changed({ ...one, ended: this.#now(), state: 'interrupted' });
                told(one.call);
            } else {
                this.#held.set(one.id, one);
            }
        }
        await this.written();
        return interrupted;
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

    begun(asked: { readonly call: string; readonly cancel: () => void; readonly target: Target }): Operation {
        const { target } = asked;
        const begun: Operation = {
            by: 'owner',
            call: asked.call,
            cancellable: true,
            id: randomId(),
            label: labelOf(asked.call, target),
            started: this.#now(),
            state: 'queued',
            steps: [],
            target,
        };
        this.#cancels.set(begun.id, asked.cancel);
        this.#changed(begun);
        return begun;
    }

    running(id: string): void {
        const one = this.#held.get(id);
        if (one?.state === 'queued') {
            this.#changed({ ...one, state: 'running' });
        }
    }

    ended(id: string, error: unknown, cancelled: boolean): void {
        const one = this.#held.get(id);
        this.#cancels.delete(id);
        if (one === undefined) {
            return;
        }
        const ended = this.#now();
        if (cancelled) {
            this.#changed({ ...one, ended, state: 'cancelled' });
        } else if (error === undefined) {
            this.#changed({ ...one, ended, state: 'done' });
        } else {
            this.#changed({ ...one, ended, failure: from(error).mode.code, state: 'failed' });
        }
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
        this.#held.delete(operation.id);
        this.#held.set(operation.id, operation);
        while (this.#held.size > most) {
            const [oldest] = this.#held.keys();
            if (oldest !== undefined) {
                this.#held.delete(oldest);
            }
        }
        for (const tell of this.#watchers) {
            told(tell, operation);
        }
        const kept = this.#kept;
        if (kept !== undefined) {
            this.#writing = this.#writing.then(async () => {
                await kept.put(operation).catch(() => undefined);
            });
        }
    }
}

// invariant: what is told an operation's watcher never changes the operation: a teller that throws, a connection
// whose asker hung up among them, is passed over.
function told(tell: (operation: Operation) => void, operation: Operation): void {
    try {
        tell(operation);
    } catch {
        return;
    }
}

// value: what an operation is called in the window, from its call and its target alone.
function labelOf(call: string, target: Target): string {
    const doing: Readonly<Record<string, string>> = {
        'images.update': 'Fetching',
        'machines.create': 'Making',
    };
    const named = target.name === '' ? 'every image' : target.name;
    return `${doing[call] ?? call} ${named}`;
}

// invariant: the target of an operation is the guest its call holds exclusive, as the lock table names it, never a
// word of its input: a machine for a call of `machines`, an image for one of `images`, and the host for any other.
export function targetOf(call: string, keys: readonly Key[]): Target {
    const held = keys.find((key) => !key.shared && key.name.startsWith('guest:'));
    const name = held === undefined ? '' : held.name.slice('guest:'.length);
    if (name !== '' && call.startsWith('machines.')) {
        return { kind: 'machine', name };
    }
    return call.startsWith('images.') ? { kind: 'image', name } : { kind: 'host', name };
}

// value: the key of an operation's context that holds what marks it running, once its keys are taken.
const runningKey = Symbol('running');

class Running {
    constructor(readonly mark: () => void) {}
}

// invariant: an operation runs once its keys are taken: the handler this wraps, placed inside the one that takes them,
// marks it running before it runs.
export function started(handler: Handler): Handler {
    return {
        invoke: async (context, input, each) => {
            const held = value(context, runningKey);
            if (held instanceof Running) {
                held.mark();
            }
            return await handler.invoke(context, input, each);
        },
        meta: () => handler.meta(),
    };
}

// value: whether a call waits for its word or plans: either is no act yet, so registers nothing (JUDGEMENT-2026-12-05
// section 1.4, `lineOf`).
function unasked(context: Context, confirms: boolean): boolean {
    return isPlanning(context) || (confirms && !isGiven(context) && !isNamed(context));
}

// invariant: an act that lasts is registered once its word is given, and its first line, queued with its id, is told
// before it waits for any key. It runs in a context of its own, which the engine's end or its cancel ends and its
// asker's hang-up never does: what its asker no longer reads is passed over, and its journal line is kept when it
// ends (plan amendment 160, JUDGEMENT-2026-12-05 sections 1.4 and 1.5).
export function operated(
    handler: Handler,
    asked: {
        readonly engine: Context;
        readonly keys: (input: Given) => readonly Key[];
        readonly registry: Operations;
    },
): Handler {
    const { registry } = asked;
    return {
        invoke: async (context, input, each) => {
            const meta = handler.meta();
            if (unasked(context, meta.confirms)) {
                return await handler.invoke(context, input, each);
            }
            const tell = operating(context) ?? (() => undefined);
            const [own, cancel] = withCancel({ signal: asked.engine.signal, values: context.values });
            const begun = registry.begun({
                call: meta.name,
                cancel,
                target: targetOf(meta.name, asked.keys(given(input))),
            });
            told(tell, begun);
            const unwatch = registry.watched((one) => {
                if (one.id === begun.id) {
                    tell(one);
                }
            });
            const running = withValue(own, runningKey, new Running(() => {
                registry.running(begun.id);
            }));
            try {
                const out = await handler.invoke(running, input, (document) => {
                    told(() => each?.(document), begun);
                });
                registry.ended(begun.id, undefined, own.signal.aborted);
                return out;
            } catch (error) {
                registry.ended(begun.id, error, own.signal.aborted);
                throw error;
            } finally {
                unwatch();
                cancel();
                await registry.written();
            }
        },
        meta: () => handler.meta(),
    };
}

async function aborted(context: Context): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    context.signal.addEventListener(
        'abort',
        () => {
            resolve(undefined);
        },
        { once: true },
    );
    if (context.signal.aborted) {
        resolve(undefined);
    }
    await promise;
}

// value: the four calls of the operations (LONG-ACTIONS section 3.5): the list, the watch of every change, the follow
// of one until it ended, and the cancel, which asks a plain yes.
export function operationsCalls(registry: Operations): readonly Handler[] {
    return [
        bind(operationsListOf, async () => await Promise.resolve({ operations: registry.list() })),
        bindWatch(operationsWatchOf, async (context, _input, each) => {
            const unwatch = registry.watched(each);
            for (const one of registry.list()) {
                each(one);
            }
            await aborted(context);
            unwatch();
        }),
        bindFollow(operationsFollowOf, async (context, input, each) => {
            const one = registry.find(input.id);
            each(one);
            if (!unended.has(one.state)) {
                return;
            }
            const { promise, resolve } = Promise.withResolvers<undefined>();
            const unwatch = registry.watched((changed) => {
                if (changed.id === one.id) {
                    each(changed);
                    if (!unended.has(changed.state)) {
                        resolve(undefined);
                    }
                }
            });
            await Promise.race([promise, aborted(context)]);
            unwatch();
        }),
        bind(operationsCancelOf, async (_context, input) => await Promise.resolve(registry.cancel(input.id))),
    ];
}
