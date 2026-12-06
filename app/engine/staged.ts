import { cancelledOperation } from '@spwn/core/engine/engine/contract/operations';
import type { Handler } from '@spwn/core/kernel/call/call';
import { phasedOn } from '@spwn/core/kernel/command/phased';
import type { Phases } from '@spwn/core/kernel/command/phased';
import { withCancel } from '@spwn/core/kernel/confirmation/context';

import type { Bound } from './bounded.ts';
import type { Fetches } from './fetches.ts';
import { across, given, unnamed } from './held.ts';
import type { Given, Holds, Key, Stage, Staged } from './held.ts';

// value: the call that asks for the turn: its name, the clock its moment is read on, how long it waits, and what cancels
// its work, none when nothing does.
export type Asking = {
    readonly cancel?: (() => void) | undefined;
    readonly name: string;
    readonly now: () => number;
    // value: what ends the wait for the keys, an operation's own cancel; none waits to the bound.
    readonly signal?: AbortSignal | undefined;
    readonly turn: Bound | undefined;
};

// value: the lock table as an act takes it: the keys it names, held around its work.
type Under = {
    readonly under: <T>(
        keys: readonly Key[],
        work: () => Promise<T>,
        asking?: Asking,
    ) => Promise<T>;
};

// value: what an act is guarded with: the keys each act takes, the clock, the bound of a quick act's wait, the acts
// staged, and the one fetch per image a staged make follows.
type Guarding = {
    readonly fetches?: Fetches | undefined;
    readonly keyed?: Holds | undefined;
    readonly now: () => number;
    readonly staged?: Staged | undefined;
    readonly turn?: Bound | undefined;
};

// value: the phases a staged act runs in, each taking its own keys on the act's own wait, none holding one across the
// next; the fetch between them follows the one shared fetch of the image.
function phasesOf(
    one: Under,
    stage: Stage,
    asked: { readonly asking: Asking; readonly fetches: Fetches; readonly input: Given },
): Phases {
    const { asking, fetches } = asked;
    const inner = { ...asking, cancel: undefined };
    return {
        claimed: async (work) => await one.under(stage.claim(asked.input), work, inner),
        fetched: async (image) => {
            if (stage.fetches(image)) {
                await fetches.followed(image, asking.name, asking.signal);
            }
        },
        made: async (guests, work) => await one.under(stage.make(guests), work, inner),
    };
}

// invariant: an act takes the keys the lock table names for it, from its input, before it runs, and runs in a context
// the table cancels when the engine ends while it runs beside the turn. An operation stays queued for its keys, with
// no bound, until it takes them or its own context ends. A staged operation holds the registry's key alone to its end,
// and takes the keys of each phase as it comes to it; one whose own context ended under it, by its cancel or the
// engine's end, is refused `engine.cancelled-queued`, never told as a failure its call does not declare.
export function alone(handler: Handler, one: Under, asked: Guarding, lasts: boolean): Handler {
    const { name } = handler.meta();
    const keys = asked.keyed ?? unnamed;
    const stage = lasts ? asked.staged?.(name) : undefined;
    const { fetches } = asked;
    return {
        invoke: async (context, input, each) => {
            const [acting, cancel] = withCancel(context);
            const words = given(input);
            const asking = {
                cancel,
                name,
                now: asked.now,
                signal: lasts ? context.signal : undefined,
                turn: lasts ? undefined : asked.turn,
            };
            if (stage === undefined || fetches === undefined) {
                return await one.under(
                    keys(name, words),
                    async () => await handler.invoke(acting, input, each),
                    asking,
                );
            }
            const phases = phasesOf(one, stage, { asking, fetches, input: words });
            return await one.under(
                across,
                async () => {
                    try {
                        return await handler.invoke(phasedOn(acting, phases), input, each);
                    } catch (error) {
                        throw context.signal.aborted ? cancelledOperation.of(name) : error;
                    }
                },
                asking,
            );
        },
        meta: () => handler.meta(),
    };
}
