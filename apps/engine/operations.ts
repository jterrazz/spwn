import {
    cancelledMidway,
    operationsCancelOf,
    operationsFollowOf,
    operationsListOf,
    operationsWatchOf,
} from '@spwn/core/engine/engine/contract/operations';
import type { Target } from '@spwn/core/engine/engine/contract/operations';
import { asksFor, bind, bindFollow, bindWatch, isPlanning } from '@spwn/core/kernel/call/call';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { operating } from '@spwn/core/kernel/command/operation';
import { isGiven, isNamed } from '@spwn/core/kernel/confirmation/confirmation';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import { aborted } from './bounded.ts';
import { cancelIn } from './cancelling.ts';
import type { Kept } from './deferred.ts';
import { given } from './held.ts';
import type { Given } from './held.ts';
import { guestOf } from './holder.ts';
import type { Key } from './keys.ts';
import type { Random } from './numbered.ts';
import { Operations, toldTo, unended } from './registry.ts';
import type { Operation } from './registry.ts';
import { runningIn } from './running.ts';
import { write } from './serve.ts';
import type { Log } from './serve.ts';
import { cancels } from './stepped.ts';
import { cancelling, endedBy } from './stoppable.ts';

export { Operations } from './registry.ts';
export type { Kept } from './deferred.ts';

// invariant: the target of an operation is the guest its call holds exclusive, as the lock table names it, never a
// word of its input: a machine for a call of `accounts`, `machines` or `plugins`, an image for one of `images`, and the
// host for
// any other.
export function targetOf(call: string, keys: readonly Key[]): Target {
    const name = keys.flatMap((key) => (key.shared ? [] : (guestOf(key.name) ?? [])))[0] ?? '';
    if (name !== '' && /^(?:accounts|machines|plugins)\./u.test(call)) {
        return { kind: 'machine', name };
    }
    return call.startsWith('images.') ? { kind: 'image', name } : { kind: 'host', name };
}

// value: whether a call waits for its word or plans: either is no act yet.
function unasked(context: Context, meta: Meta, input: string): boolean {
    return (
        isPlanning(context) ||
        (meta.confirms && !isGiven(context) && !isNamed(context) && asksFor(meta, input))
    );
}

// value: an operation as its call holds it: the one the registry began, none before its ack, and what stops telling
// its asker each change.
type Acking = { begun?: Operation; unwatch: () => void };

// invariant: an operation whose work threw ends as it threw once begun; one registered before its claim ends so when
// its owner cancelled it or the engine ended, and is withdrawn when its claim refused it.
function threw(
    registry: Operations,
    asked: {
        readonly acking: Acking;
        readonly claims: boolean;
        readonly engine: Context;
        readonly meta: Meta;
    },
    id: string,
    error: unknown,
): void {
    const by = asked.engine.signal.aborted ? 'engine' : 'work';
    const cancelled = registry.list().some((one) => one.id === id && one.state === 'cancelling');
    if (asked.acking.begun !== undefined || (asked.claims && (by === 'engine' || cancelled))) {
        registry.ended(id, { by, error, halts: asked.meta.halts === true, kind: 'threw' });
    } else if (asked.claims) {
        registry.withdrawn(id, error);
    }
}

// invariant: whoever asked an operation that ended by its cancel, theirs or one asked elsewhere, is told that it was
// cancelled, never what the cancel broke in its work.
function toldOf(registry: Operations, id: string, error: unknown): unknown {
    const one = registry.list().find((held) => held.id === id);
    return one?.state === 'cancelled' && !cancels(from(error).mode.code)
        ? cancelledMidway.of(one.label)
        : error;
}

// value: what its asker's documents pass through: one its asker no longer reads is passed over.
function passed(each: ((document: unknown) => void) | undefined): (document: unknown) => void {
    return (document) => {
        try {
            each?.(document);
        } catch {
            return;
        }
    };
}

// value: the target of a make registered before its claim named its machine.
const unclaimed: Target = { kind: 'machine', name: '' };

// invariant: a make that waits before its claim tells its asker what it waits for, at once, on lines that name no machine
// yet: its queued operation alone, never the end of one withdrawn, whose refusal its call answers.
function awaiting(
    registry: Operations,
    asked: { readonly call: string; readonly cancel: () => void; readonly id: string },
    tell: (operation: Operation) => void,
): () => void {
    registry.begun({ ...asked, target: unclaimed });
    return registry.watched((one) => {
        if (one.id === asked.id && one.state === 'queued' && one.target === unclaimed) {
            toldTo(tell, one);
        }
    });
}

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
        acking.unwatch();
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
// asker's hang-up never does, but for an act that halts, whose person's going is its cancel (`endedBy`): what its asker
// no longer reads is passed over, and its journal line is kept when it ends. It ends `interrupted` when the engine's
// end ended it, `cancelled` when it threw once its cancel was asked. Its work is handed its progress, whose steps and
// measures the registry tells on its lines.
// invariant: an act that `claims` is acked only once its claim took its id, with that id as its target, never the one
// its input folds to, which may be another machine's: one refused at its claim, its name taken, is refused before any
// line, and leaves no operation. It is registered at once all the same, queued with no machine named, so the tray
// cancels it and a quit counts it while it waits for the turn: cancelled there it ends cancelled, ended by the engine
// interrupted, and refused at its claim it is withdrawn. What it waits for before its claim is told its asker as it is
// begun to be waited for (`awaiting`).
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
            if (unasked(context, meta, input)) {
                return await handler.invoke(context, input, each);
            }
            const tell = operating(context) ?? (() => undefined);
            const [own, cancel, end] = cancelling({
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
                acking.unwatch = awaiting(registry, { call: meta.name, cancel, id }, tell);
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
            const heard = endedBy(context, registry, { engine: asked.engine, id, input, meta });
            try {
                const out = await handler.invoke(running, input, passed(each));
                begin(target, true);
                registry.ended(id, { kind: 'returned' });
                return out;
            } catch (error) {
                threw(registry, { ...asked, acking, meta }, id, error);
                throw toldOf(registry, id, error);
            } finally {
                acking.unwatch();
                heard();
                end();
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

// value: the four calls of the operations: the list, the watch of every change, the follow of one until it ended, and
// the cancel, which asks a plain yes.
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
        bind(operationsCancelOf, cancelIn(registry)),
    ];
}
