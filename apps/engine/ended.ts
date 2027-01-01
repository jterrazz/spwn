import { missingOf } from '@spwn/core/engine/engine/contract/scoped';
import type { Refused } from '@spwn/core/engine/engine/contract/scoped';
import { brick, isPanic, isPlanning } from '@spwn/core/kernel/call/call';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { calledBy } from '@spwn/core/kernel/call/caller';
import {
    recordedTarget,
    recording,
    recordTarget,
    value,
    withValue,
} from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { within } from './bounded.ts';
import type { Bound } from './bounded.ts';
import { given } from './held.ts';
import { naming, ofSeveral } from './naming.ts';
import { write } from './serve.ts';
import type { Logged } from './serve.ts';
import { handing, Timing, timing } from './timed.ts';
import type { Ended } from './timed.ts';

// value: what keeps a line of the journal for an act that ended, by the name of its call and what it ended on.
export type Keep = (
    context: Context,
    name: string,
    error: unknown,
    detail?: {
        readonly actor: 'need-fix' | 'you';
        readonly begun: boolean;
        readonly needs?: string;
        readonly took: number;
    },
) => Promise<void>;

// value: what the engine does with every act that ended: the clock it is timed on, none reading the log's, what is
// handed it, and what keeps its line of the journal, none handing or keeping nothing.
export type Acts = {
    readonly clock?: (() => number) | undefined;
    readonly ended?: Ended | undefined;
    readonly keep?: Keep | undefined;
    // value: a word of a call's input as its person typed it, for the log; none says each as it came.
    readonly typed?: ((word: string) => string) | undefined;
    // value: what is told of an act whose line may be missing from the journal, and whether the act ended well.
    readonly unwritten?: ((name: string, done: boolean) => void) | undefined;
};

// value: a context with the values of the one it is handed, which no end of that one ends.
function unended(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

// value: what keeps the journal, the grace it is given, none waiting for it whole, and what is told of an act whose
// line was not kept: refused, or not kept within the grace it names. `done` says the act itself ended well.
export type Journal = {
    readonly bound?: Bound | undefined;
    readonly keep: Keep;
    readonly lost: (name: string, how: { readonly done: boolean; readonly grace?: number }) => void;
};

// value: what keeps the lines of one call, none when nothing keeps any; one it lost is a line of the log.
export function keptBy(
    asked: Acts & Logged & { readonly bound?: Bound | undefined },
    meta: Meta,
): Journal | undefined {
    const { bound, keep } = asked;
    return (
        keep && {
            bound,
            keep,
            lost: (name, { done, grace }) => {
                write(asked.log, asked.now(), {
                    about: brick(meta),
                    says: `${name} ended, and its line of the journal was not kept${grace === undefined ? '' : ` within ${String(grace)} ms`}`,
                });
                asked.unwritten?.(name, done);
            },
        }
    );
}

// invariant: the line of the journal is waited for no longer than the grace: past it, or refused, the act answers as it
// ended, and the engine is told the line was not kept, by the act's name alone, once. What the journal lost is never
// said as the act's failure, which would have it asked again.
async function journal(
    kept: Journal,
    context: Context,
    name: string,
    error: unknown,
): Promise<void> {
    const done = error === undefined;
    let told = false;
    const lost = (grace?: number): void => {
        if (!told) {
            told = true;
            handing(() => {
                kept.lost(name, grace === undefined ? { done } : { done, grace });
            });
        }
    };
    const keeping = async (): Promise<void> => {
        try {
            const held = value(context, timing);
            const needs = done ? undefined : missingOf(error);
            await kept.keep(unended(context), name, error, {
                actor: name === 'needs.fix' ? 'need-fix' : 'you',
                // value: an act is timed from where it begins, and one the gate refused never is.
                begun: held instanceof Timing,
                ...(needs === undefined ? {} : { needs }),
                took: held instanceof Timing ? held.took : 0,
            });
        } catch {
            lost();
        }
    };
    if (!(await within(keeping(), kept.bound)) && kept.bound !== undefined) {
        lost(kept.bound.grace);
    }
}

// invariant: a copy a machine asks may name the machine itself beside the other: its line is about the other, and about
// both, in the order of the copy, when it is between two others. Any other act on several machines names none.
function others(context: Context, name: string, machines: readonly string[]): readonly string[] {
    const caller = calledBy(context);
    if (name !== 'machines.cp' || caller === undefined || machines.length < 2) {
        return machines;
    }
    const apart = machines.filter((one) => one !== caller.id && one !== caller.name);
    return [[...new Set(apart.length === 0 ? machines : apart)].join(' to ')];
}

// invariant: an act that ended well and named no machine itself is about the one its words name, so its line is never
// silent about which; one refused may have named what is no machine, and one of a secret says its own. One a machine
// asked names what the gate found, so its line says it however it ended.
function about(context: Context, name: string, input: string): void {
    const [only, ...more] = others(context, name, naming[name]?.(given(input)) ?? []);
    if (only !== undefined && more.length === 0 && recordedTarget(context) === undefined) {
        recordTarget(context, name, only);
    }
}

// value: the one machine a call refused to a machine names, none when it names several, a secret, or cannot be read.
function aimedAt(context: Context, meta: Meta, raw: string): string | undefined {
    const { scope, secret } = meta;
    if (scope === undefined || scope === 'never' || secret === true) {
        return undefined;
    }
    try {
        const [only, ...more] = others(context, meta.name, scope.on(raw));
        return more.length === 0 ? only : undefined;
    } catch {
        return undefined;
    }
}

// invariant: a call the gate refused to a machine is kept as an act is, a read as well, and never changes the answer.
export function refusing(kept: Journal): Refused {
    return async (asked, meta, raw, why) => {
        const context = recording(asked, meta.name, meta.secret);
        const target = aimedAt(context, meta, raw);
        if (target !== undefined) {
            recordTarget(context, meta.name, target);
        }
        await journal(kept, context, meta.name, why);
    };
}

// invariant: an act is a call `lined.ts` keeps a line of. Each one that ended keeps one line of the
// journal, by its declared name and what it ended on, once the engine is free for the next call, in a context its
// asker going never ends; the answer is the act's, whether the line was kept or not, and waits for the journal no
// longer than the grace it is handed.
export function journaled(handler: Handler, kept: Journal): Handler {
    return {
        invoke: async (parent, input, each) => {
            if (isPlanning(parent)) {
                return await handler.invoke(parent, input, each);
            }
            const { name, secret } = handler.meta();
            const several = ofSeveral(name, given(input));
            const act = recording(parent, several ? undefined : name, secret);
            const context = withValue(act, timing, new Timing());
            let out: unknown;
            try {
                out = await handler.invoke(context, input, each);
            } catch (error) {
                if (!isPanic(error)) {
                    if (secret !== true && calledBy(parent) !== undefined) {
                        about(context, name, input);
                    }
                    await journal(kept, context, name, error);
                }
                throw error;
            }
            if (secret !== true) {
                about(context, name, input);
            }
            await journal(kept, context, name, undefined);
            return out;
        },
        meta: () => handler.meta(),
    };
}

// invariant: a session a machine was not let open leaves a line as a refused act does, though one a person asks, and
// one that opens elsewhere (`session.ts`), leave none here.
export function unopened(handler: Handler, kept: Journal): Handler {
    return {
        invoke: async (context, input, each) => {
            try {
                return await handler.invoke(context, input, each);
            } catch (error) {
                if (calledBy(context) !== undefined && !isPanic(error)) {
                    const { name, secret } = handler.meta();
                    const act = recording(context, name, secret);
                    about(act, name, input);
                    await journal(kept, act, name, error);
                }
                throw error;
            }
        },
        meta: () => handler.meta(),
    };
}
