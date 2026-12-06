import {
    operationsCancelOf,
    operationsFollowOf,
    operationsListOf,
    operationsWatchOf,
} from '@spwn/core/engine/engine/contract/operations';
import type { Target } from '@spwn/core/engine/engine/contract/operations';
import { bind, bindFollow, bindWatch, isPlanning } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { progressingOn } from '@spwn/core/kernel/call/progress';
import type { Progress } from '@spwn/core/kernel/call/progress';
import { operating } from '@spwn/core/kernel/command/operation';
import { isGiven, isNamed } from '@spwn/core/kernel/confirmation/confirmation';
import { value, withCancel, withValue } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { aborted } from './bounded.ts';
import { given } from './held.ts';
import type { Given, Key } from './held.ts';
import { Operations, toldTo, unended } from './registry.ts';
import type { Kept, Operation, Random } from './registry.ts';
import { write } from './serve.ts';
import type { Log } from './serve.ts';

export { Operations } from './registry.ts';
export type { Kept } from './registry.ts';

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
    readonly claimed: (id: string) => void;
    readonly id: string;
    readonly mark: () => void;

    constructor(
        id: string,
        marks: { readonly claimed: (id: string) => void; readonly mark: () => void },
    ) {
        this.id = id;
        this.mark = marks.mark;
        this.claimed = marks.claimed;
    }
}

// value: the id of the operation this context runs, none for an act that is no operation.
export function operationOf(context: Context): string | undefined {
    const held = value(context, runningKey);
    return held instanceof Running ? held.id : undefined;
}

// value: what tells the operation this context runs the id its claim took, which acks it with that id as its target;
// nothing for an act that is no operation.
export function claimedOf(context: Context): (id: string) => void {
    const held = value(context, runningKey);
    return held instanceof Running ? held.claimed : () => undefined;
}

// invariant: an operation runs once its keys are taken: the handler this wraps, placed inside the one that takes them,
// marks it running before it runs; one whose context ended while it waited was refused by the wait, and never gets here.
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

// value: the context the work of the operation of that id runs in: what marks it running once its keys are taken, while
// it `marks` (a make registered before its claim stays queued until its claim named it), and its progress, told through
// the registry.
function runningIn(
    own: Context,
    registry: Operations,
    begun: {
        readonly claimed: (id: string) => void;
        readonly id: string;
        readonly marks: () => boolean;
    },
): Context {
    const { id } = begun;
    const progress: Progress = {
        measure: (measure) => {
            registry.measured(id, measure);
        },
        step: (name) => {
            registry.stepped(id, name);
        },
    };
    const marked = withValue(
        own,
        runningKey,
        new Running(id, {
            claimed: begun.claimed,
            mark: () => {
                if (begun.marks()) {
                    registry.running(id);
                }
            },
        }),
    );
    return progressingOn(marked, progress);
}

// value: whether a call waits for its word or plans: either is no act yet (JUDGEMENT-2026-12-05 section 1.4).
function unasked(context: Context, confirms: boolean): boolean {
    return isPlanning(context) || (confirms && !isGiven(context) && !isNamed(context));
}

// value: whether an operation that ended before its claim is kept: cancelled by its owner, or ended by the engine.
function kept(registry: Operations, id: string, by: 'engine' | 'work'): boolean {
    return by === 'engine' || registry.list().some((one) => one.id === id && one.state === 'cancelling');
}

// value: an operation as its call holds it: the one the registry began, none before its ack, and what stops telling
// its asker each change.
type Acking = { begun?: Operation; unwatch: () => void };

// value: the target of a make registered before its claim named its machine.
const unclaimed: Target = { kind: 'machine', name: '' };

// invariant: an operation is begun once: its first line is told its asker, then each change of it, and one begun
// once its claim took its keys is running at once. One registered before its claim is begun under the id the claim
// took, the operation the registry already lists.
function beginner(
    registry: Operations,
    asked: {
        readonly call: string;
        readonly cancel: () => void;
        readonly id: string;
        readonly registered: boolean;
    },
    held: { readonly acking: Acking; readonly tell: (operation: Operation) => void },
): (target: Target, running: boolean) => void {
    const { acking, tell } = held;
    const { call, cancel, id } = asked;
    return (target, running) => {
        if (acking.begun !== undefined) {
            return;
        }
        const begun = asked.registered
            ? registry.claimed(id, target)
            : registry.begun({ call, cancel, id, target });
        if (begun === undefined) {
            return;
        }
        acking.begun = begun;
        toldTo(tell, begun);
        acking.unwatch = registry.watched((one) => {
            if (one.id === begun.id) {
                tell(one);
            }
        });
        if (running) {
            registry.running(begun.id);
        }
    };
}

// invariant: an act that lasts is registered once its word is given, and its first line, queued with its id, is told
// before it waits for any key. It runs in a context of its own, which the engine's end or its cancel ends and its
// asker's hang-up never does: what its asker no longer reads is passed over, and its journal line is kept when it
// ends (plan amendment 160, JUDGEMENT-2026-12-05 sections 1.4 and 1.5). It ends `interrupted` when the engine's end
// ended it, `cancelled` when it threw once its cancel was asked. Its work is handed its progress, whose steps and
// measures the registry tells on its lines.
// invariant: an act that `claims` is acked only once its claim took its id, with that id as its target, never the one
// its input folds to, which may be another machine's (LA-L4 finding 1): one refused at its claim, its name taken, is
// refused before any line, and leaves no operation. It is registered at once all the same, queued with no machine
// named, so the tray cancels it and a quit counts it while it waits for the turn (LA-L4 read finding 5): cancelled
// there it ends cancelled, ended by the engine interrupted, and refused at its claim it is withdrawn.
export function operated(
    handler: Handler,
    asked: {
        readonly claims: boolean;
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
            const [own, cancel] = withCancel({
                signal: asked.engine.signal,
                values: context.values,
            });
            const target = targetOf(meta.name, asked.keys(given(input)));
            const id = registry.reserved();
            const acking: Acking = { unwatch: () => undefined };
            const begin = beginner(
                registry,
                { call: meta.name, cancel, id, registered: asked.claims },
                { acking, tell },
            );
            if (asked.claims) {
                registry.begun({ call: meta.name, cancel, id, target: unclaimed });
            } else {
                begin(target, false);
            }
            const running = runningIn(own, registry, {
                claimed: (claimed) => {
                    begin({ kind: 'machine', name: claimed }, true);
                },
                id,
                marks: () => !asked.claims || acking.begun !== undefined,
            });
            try {
                const out = await handler.invoke(running, input, (document) => {
                    try {
                        each?.(document);
                    } catch {
                        return;
                    }
                });
                begin(target, true);
                registry.ended(id, { kind: 'returned' });
                return out;
            } catch (error) {
                const by = asked.engine.signal.aborted ? 'engine' : 'work';
                if (acking.begun !== undefined || (asked.claims && kept(registry, id, by))) {
                    registry.ended(id, { by, error, kind: 'threw' });
                } else if (asked.claims) {
                    registry.withdrawn(id, error);
                }
                throw error;
            } finally {
                acking.unwatch();
                cancel();
                await registry.written();
            }
        },
        meta: () => handler.meta(),
    };
}

// value: the follow of one operation: where it stands, then each change, until it ended or its asker let go.
async function followed(
    registry: Operations,
    context: Context,
    id: string,
    each: (operation: ReturnType<Operations['find']>) => void,
): Promise<void> {
    const one = registry.find(id);
    each(one);
    if (!unended.has(one.state)) {
        return;
    }
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const unwatch = registry.watched((changed) => {
        if (changed.id !== one.id) {
            return;
        }
        each(changed);
        if (!unended.has(changed.state)) {
            resolve(undefined);
        }
    });
    await Promise.race([promise, aborted(context.signal)]);
    unwatch();
}

// invariant: the registry of an engine is opened from the memory's store once the memory is open, and each operation
// a stopped engine left unended is a line of the log, read `interrupted`.
export async function reopened(
    fields: { readonly operations?: Kept | undefined; readonly random?: Random | undefined },
    said: { readonly log: Log; readonly now: () => number },
): Promise<Operations> {
    const registry = new Operations({
        kept: fields.operations,
        now: said.now,
        random: fields.random,
    });
    await registry.opened((one) => {
        write(said.log, said.now(), {
            about: 'engine',
            says: `${one.label} (${one.call}, ${one.id}) was interrupted when Spwn stopped`,
        });
    });
    return registry;
}

// value: the names of the four calls of the operations, which the engine serves beside the calls the program
// declares: the ledgers count them as calls the port declares.
export const operationsNamed: readonly string[] = [
    operationsListOf.name,
    operationsWatchOf.name,
    operationsFollowOf.name,
    operationsCancelOf.name,
];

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
            await aborted(context.signal);
            unwatch();
        }),
        bindFollow(operationsFollowOf, async (context, input, each) => {
            await followed(registry, context, input.id, each);
        }),
        bind(
            operationsCancelOf,
            async (_context, input) => await Promise.resolve(registry.cancel(input.id)),
        ),
    ];
}
