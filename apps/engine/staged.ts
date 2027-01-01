import { machineChanged } from '@spwn/core/engine/engine/contract';
import { cancelledOperation, cancelledRunning } from '@spwn/core/engine/engine/contract/operations';
import { macOnly } from '@spwn/core/engine/engine/contract/scoped';
import { underwayOf } from '@spwn/core/extension/display';
import type { Handler } from '@spwn/core/kernel/call/call';
import { calledBy } from '@spwn/core/kernel/call/caller';
import { phasedOn } from '@spwn/core/kernel/call/phased';
import type { Phases } from '@spwn/core/kernel/call/phased';
import { progressOf } from '@spwn/core/kernel/call/progress';
import { stoppingOn } from '@spwn/core/kernel/call/stopped';
import type { Stop } from '@spwn/core/kernel/call/stopped';
import { withCancel } from '@spwn/core/kernel/confirmation/context';

import type { Bound } from './bounded.ts';
import type { Fetches } from './fetches.ts';
import { across, given, unnamed, word } from './held.ts';
import type { Given, Holds, Stage, Staged } from './held.ts';
import type { Key } from './keys.ts';
import { lending, stepping } from './lent.ts';
import type { Lend, Lending } from './lent.ts';
import { namedIn, naming } from './naming.ts';
import { unended } from './registry.ts';
import type { Operations } from './registry.ts';
import { claimedOf, operationOf } from './running.ts';
import type { Spelled } from './spelled.ts';

// value: the call that asks for the turn: its name, the clock its moment is read on, how long it waits, and what cancels
// its work, none when nothing does.
export type Asking = {
    readonly cancel?: (() => void) | undefined;
    // value: what ends the wait for keys the act lent and takes again, the engine's end alone for an operation, so a
    // cancel is undone under its own keys; none is the `signal`.
    readonly ends?: AbortSignal | undefined;
    readonly name: string;
    readonly now: () => number;
    // value: what ends the wait for the keys, an operation's own cancel; none waits to the bound.
    readonly signal?: AbortSignal | undefined;
    readonly turn: Bound | undefined;
    // value: what is told once, by the act that holds its keys, when it has to wait for them; none tells nobody.
    readonly waits?: ((step: string) => void) | undefined;
};

// value: the work of an act, handed what lends its keys.
export type Work<T> = (lend: Lend) => Promise<T>;

// value: the lock table as an act takes it: the keys it names, held around its work.
type Under = {
    readonly under: <T>(keys: readonly Key[], work: Work<T>, asking?: Asking) => Promise<T>;
};

// value: what an act is guarded with: what ends its wait for keys it lent, the keys each act takes, the clock, the bound of a quick act's wait, the acts
// staged, and the one fetch per image a staged make follows.
type Guarding = {
    readonly ends?: AbortSignal | undefined;
    readonly fetches?: Fetches | undefined;
    readonly keyed?: Holds | undefined;
    readonly now: () => number;
    readonly operations?: Operations | undefined;
    readonly spelled?: Spelled | undefined;
    readonly staged?: Staged | undefined;
    readonly turn?: Bound | undefined;
};

// value: the operations a person or a script waits for at a terminal: refused at the bound of a quick act, by the name
// of what runs, rather than queued behind it with nothing said.
const awaited: ReadonlySet<string> = new Set(['plugins.update']);

// value: the call whose operation a stop cancels, the make.
const makeCall = 'machines.create';

// invariant: a stop cancels the running make of that token alone: a token of another call, of no operation this engine
// runs, or of one that ended or is being cancelled already, cancels nothing. It answers what goes on of the fetch that
// make followed, once a fetch nobody else waits for has ended; it never waits for the make, whose undoing takes the
// keys the stop holds.
function stopOf(registry: Operations | undefined, fetches: Fetches | undefined): Stop {
    return async (token) => {
        const making = registry?.list().find((one) => one.id === token);
        if (
            making?.call === makeCall &&
            making.state !== 'cancelling' &&
            unended.has(making.state)
        ) {
            registry?.cancel(token);
        }
        return making?.call === makeCall ? await fetches?.left(token) : undefined;
    };
}

// value: how a make went before its claim named its machine: whether it claimed it, and what the wait of that claim was
// refused with, its work never begun.
type Went = { claimed: boolean; refused?: unknown };

// value: the phases a staged act runs in, each taking its own keys on the act's own wait, none holding one across the
// next; the fetch between them follows the one shared fetch of the image. Its claim tells its operation the id it
// took, which acks it under that id. Its token is its operation's id, and its undoing takes the claim's keys again on a
// wait no cancel ends, so a make cancelled still takes its record back. Its make lends the turn while the image is
// copied, so no act on another machine waits for that copy. The wait of its claim alone has a bound: once
// claimed, a make waits for its keys whole.
function phasesOf(
    one: Under,
    stage: Stage,
    asked: {
        readonly asking: Asking;
        readonly claimed: (id: string) => void;
        // value: whether its asker may have an image fetched, which no machine may.
        readonly fetched: boolean;
        readonly fetches: Fetches;
        readonly input: Given;
        readonly token: string;
        readonly went: Went;
    },
): Phases {
    const { asking, fetches } = asked;
    const claiming = { ...asking, cancel: undefined };
    const inner = { ...claiming, turn: undefined };
    let using = '';
    return {
        claimed: async (work, image) => {
            using = image;
            let begun = false;
            const claim: typeof work = async () => {
                begun = true;
                return await work();
            };
            try {
                const id = await one.under(stage.claim(asked.input, image), claim, claiming);
                asked.went.claimed = true;
                asked.claimed(id);
                return id;
            } catch (error) {
                if (!begun) {
                    asked.went.refused = error;
                }
                throw error;
            }
        },
        fetched: async (image) => {
            if (!stage.fetches(image)) {
                return;
            }
            if (!asked.fetched) {
                throw macOnly.of('images update');
            }
            return await fetches.followed(image, {
                name: asking.name,
                signal: asking.signal,
                token: asked.token,
            });
        },
        made: async (guests, work) =>
            await one.under(stage.make(guests), async (lend) => await work(stepping(lend)), inner),
        token: asked.token,
        undone: async (work) =>
            await one.under(stage.claim(asked.input, using), work, { ...inner, signal: undefined }),
    };
}

function bornIn(input: Given): readonly unknown[] {
    return Array.isArray(input.born) ? input.born : [];
}

// value: which machine an act names is another one now than the one it was asked for; -1 when none is.
function replaced(first: Given, now: Given): number {
    const then = bornIn(first);
    return bornIn(now).findIndex(
        (one, at) => one !== '' && then[at] !== undefined && then[at] !== '' && then[at] !== one,
    );
}

// invariant: an act that names its machine by any word holds the key of the machine that word names while it runs: the
// word is read before the keys are taken and again under them, since a machine may be renamed while the act waits, and
// an act whose word names another key by then lets its keys go and takes the other's.
// invariant: an act is bound to the machine it was asked for, by its creation: one that waited while that machine was
// deleted and another took its name does nothing and says so. A machine nobody could tell, then or now, is no other one.
async function spelt(
    one: Under,
    words: Given,
    act: {
        readonly asking: Asking;
        readonly invoke: (lend: Lend, lent: Lending) => Promise<unknown>;
        readonly keys: Holds;
        readonly named: () => Promise<Given>;
    },
): Promise<unknown> {
    const { name } = act.asking;
    const first = await act.named();
    const taken = async (input: Given): Promise<unknown> => {
        const lent = { input, keys: act.keys(name, input), name };
        const under = async (lend: Lend): Promise<{ answer: unknown } | { moved: Given }> => {
            const now = await act.named();
            const other = replaced(first, now);
            if (other !== -1) {
                throw machineChanged.of(naming[name]?.(now)[other] ?? '');
            }
            return String(namedIn(name, now)) === String(namedIn(name, input))
                ? { answer: await act.invoke(lend, lent) }
                : { moved: now };
        };
        const ended = await one.under(lent.keys, under, act.asking);
        return 'moved' in ended ? await taken(ended.moved) : ended.answer;
    };
    return await taken(first);
}

// invariant: an act takes the keys the lock table names for it, from its input, before it runs, and runs in a context
// the table cancels when the engine ends while it runs beside the turn. An operation stays queued for its keys, with
// no bound but for one `awaited` and for a make that has claimed nothing yet, until it takes them or its own context
// ends; an act that halts leaves its place as well once its person goes. A staged operation holds the registry's key
// alone to its end, and takes the keys of each phase as it comes to it, its token its operation's id; an act no
// operation runs takes its row's keys whole. One whose own context ended under it, by its cancel or the engine's end, is refused
// `engine.cancelled-queued` while its claim had not run, and `engine.cancelled` once it had, so a make that claimed
// its machine is never told it did nothing; never a failure its call does not declare.
export function alone(handler: Handler, one: Under, asked: Guarding, lasts: boolean): Handler {
    const { halts, name } = handler.meta();
    const keys = asked.keyed ?? unnamed;
    const stage = lasts ? asked.staged?.(name) : undefined;
    const { fetches } = asked;
    const stop = stopOf(asked.operations, fetches);
    return {
        invoke: async (context, input, each) => {
            const [acting, cancel] = withCancel(stoppingOn(context, stop));
            const words = given(input);
            const asking = {
                cancel,
                name,
                now: asked.now,
                signal: lasts || halts === true ? context.signal : undefined,
                turn: lasts && !awaited.has(name) ? undefined : asked.turn,
                waits: progressOf(context).step,
            };
            const token = operationOf(context);
            if (stage === undefined || fetches === undefined || token === undefined) {
                return await spelt(one, words, {
                    asking: { ...asking, ends: asked.ends },
                    invoke: async (lend, lent) =>
                        await handler.invoke(lending(acting, lend, lent), input, each),
                    keys,
                    named: async () => (await asked.spelled?.(acting, name, words)) ?? words,
                });
            }
            const bounded = { ...asking, turn: asked.turn };
            const went: Went = { claimed: false };
            const phases = phasesOf(one, stage, {
                asking: bounded,
                claimed: claimedOf(context),
                fetched: calledBy(context) === undefined,
                fetches,
                input: words,
                token,
                went,
            });
            return await one.under(
                across,
                async () => {
                    try {
                        return await handler.invoke(phasedOn(acting, phases), input, each);
                    } catch (error) {
                        if (!context.signal.aborted) {
                            throw went.refused ?? error;
                        }
                        const mode = went.claimed ? cancelledRunning : cancelledOperation;
                        throw mode.of(underwayOf(name, word(words, 'name')));
                    }
                },
                bounded,
            );
        },
        meta: () => handler.meta(),
    };
}
