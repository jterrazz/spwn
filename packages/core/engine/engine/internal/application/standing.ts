import { thisMac } from '../../../../extension/machine.ts';
import type { Handler, Meta, Plan } from '../../../../kernel/call/call.ts';
import { foreseenMark, isPlan } from '../../../../kernel/call/foreseen.ts';
import { field } from '../../../../kernel/call/meta.ts';
import { isPlanning, planning } from '../../../../kernel/call/planning.ts';
import {
    markNeeded,
    nameNeeded,
    needed,
    wordless,
    wordNeeded,
} from '../../../../kernel/confirmation/confirmation.ts';
import { value, withValue } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import {
    asksPerson,
    changed,
    judgedBy,
    marked,
    personAsked,
    shownAs,
    shownOf,
    tells,
    unshown,
    untold,
} from '../../../../kernel/confirmation/known.ts';
import { isMark } from '../../../../kernel/confirmation/mark.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { noMachine } from '../../../host/modes.ts';

// value: the creation of the machine a word names, a machine deleted and made again under its name having another.
type Creation = (context: Context, machine: string) => Promise<string>;

// value: how a machine is told from another made under its name: its creation, and the mark a window was shown it with,
// empty when nothing tells it.
export type Told = { readonly creation: Creation; readonly known: Creation };

const kept = 'kept:';
const doubt = 'doubt:';
const judgedKey = Symbol('standing.judged');

type Asked = { readonly context: Context; readonly raw: string };

// value: the input that names the machine a call is on, as its contract says it: its selector, or else the one whose
// thing a person knows by a name, or else the one called so; none for a call on no machine.
function naming(meta: Meta): Meta['inputs'][number] | undefined {
    const { inputs, knows } = meta;
    return (
        inputs.find((one) => one.on) ??
        inputs.find((one) => one.name === knows && !one.many) ??
        inputs.find((one) => one.name === 'machine' && !one.many)
    );
}

// value: the machine a call is asked on, This Mac when its selector is left out; none for a call that names none.
export function aimed(meta: Meta, raw: string): string {
    const input = naming(meta);
    if (input === undefined) {
        return '';
    }
    return field(raw, input.name) || (input.on ? thisMac : '');
}

// value: whether a call is confirmed by the name of its machine, whose mark it judges itself.
function byName(meta: Meta): boolean {
    return meta.names !== '' && meta.names === naming(meta)?.name;
}

const waiting = new Set([markNeeded.code, nameNeeded.code, needed.code, wordNeeded.code]);

type Each = Parameters<Handler['invoke']>[2];

// value: one question: what it is about, the mark of the machine it is on, and that mark with the one of what it says.
type Question = {
    readonly machine: string;
    readonly refusal: FailureError;
    readonly seen: string;
};

class Standing {
    readonly #handler: Handler;
    readonly #told: Told;

    constructor(handler: Handler, told: Told) {
        this.#handler = handler;
        this.#told = told;
    }

    // invariant: a machine that is not there is told as such, so one made since is another; a creation that cannot be
    // read, or says no time, tells no machine from the next, and the call is refused rather than made on a doubt.
    async #made(context: Context, machine: string): Promise<string> {
        if (machine === '') {
            return '';
        }
        let creation = '';
        try {
            creation = await this.#told.creation(context, machine);
        } catch (error) {
            if (held(error)?.mode.code === noMachine.code) {
                return 'none';
            }
        }
        if (!tells(creation)) {
            throw untold.of(machine);
        }
        return creation;
    }

    async #planned({ context, raw }: Asked): Promise<readonly [Plan, string] | undefined> {
        const plan = await this.#handler.invoke(planning(context), raw);
        return isPlan(plan) && plan.seen !== undefined && plan.seen !== ''
            ? [plan, plan.seen]
            : undefined;
    }

    // invariant: the plan of a call confirmed by the name of its machine carries the mark of that very machine, which the
    // call judges itself: it stays as it is, once the creation it holds is told.
    async #folded({ context, raw }: Asked, seen: string): Promise<string> {
        const meta = this.#handler.meta();
        const made = await this.#made(context, aimed(meta, raw));
        return byName(meta) ? seen : marked([made, seen]);
    }

    // value: the question the call asks a person now, or its answer where it asks none.
    async #question({ context, raw }: Asked, each?: Each): Promise<Question | { answer: unknown }> {
        let refusal: FailureError | undefined;
        try {
            return { answer: await this.#handler.invoke(personAsked(context), raw, each) };
        } catch (error) {
            refusal = held(error);
            if (refusal === undefined || !waiting.has(refusal.mode.code)) {
                throw error;
            }
        }
        const machine = aimed(this.#handler.meta(), raw);
        const holds = machine !== '' || refusal.seen.startsWith(foreseenMark);
        if (!holds || refusal.seen.startsWith(doubt)) {
            throw refusal;
        }
        const made = marked([await this.#made(context, machine)]);
        const said = marked([refusal.seen === '' ? refusal.subject : refusal.seen]);
        return { machine: `${kept}${made}`, refusal, seen: `${kept}${made}.${said}` };
    }

    // invariant: a person at a terminal is asked with the mark of the machine and of what the question says.
    async ask(asked: Asked, each?: Each): Promise<unknown> {
        const now = await this.#question(asked, each);
        if ('answer' in now) {
            return now.answer;
        }
        throw now.refusal.mode.asking(now.refusal.subject, now.seen);
    }

    // value: the yes of a person, which runs the call once its question is the same as they read.
    async answered({ context, raw }: Asked, each?: Each): Promise<unknown> {
        const now = await this.#question({ context: wordless(context), raw }, each);
        if ('answer' in now) {
            return now.answer;
        }
        const { machine, refusal, seen } = now;
        const shown = shownOf(context);
        if (shown !== seen) {
            const another = shown.split('.', 1)[0] !== machine;
            throw changed.asking(this.#since(raw, refusal.subject, another), seen);
        }
        const meta = this.#handler.meta();
        const byMachine = refusal.mode.code === nameNeeded.code && byName(meta);
        const own = byMachine || refusal.seen.startsWith(foreseenMark) ? '' : refusal.seen;
        return await this.#handler.invoke(shownAs(unshown(context), own), raw, each);
    }

    #since(raw: string, subject: string, another: boolean): string {
        const machine = aimed(this.#handler.meta(), raw);
        return another
            ? `${machine} is another machine now, made under that name since; ${subject}`
            : subject;
    }

    // value: the plan of the call, its mark holding the machine it was read on; the call's own when it is on none.
    async plan(asked: Asked): Promise<unknown> {
        const plan = await this.#handler.invoke(asked.context, asked.raw);
        const on = aimed(this.#handler.meta(), asked.raw);
        return on !== '' && isPlan(plan) && plan.seen !== undefined && plan.seen !== ''
            ? { ...plan, seen: await this.#folded(asked, plan.seen) }
            : plan;
    }

    // value: the plan a call would be held to, none for one that has none, or is handed the digest of the one it runs.
    async #holding({ context, raw }: Asked): Promise<readonly [Plan, string] | undefined> {
        const { plans } = this.#handler.meta();
        return !plans || field(raw, 'seen') !== ''
            ? undefined
            : await this.#planned({ context: unshown(wordless(context)), raw });
    }

    // invariant: a call that judges its word itself is handed the judge, which folds the machine into the mark of the plan
    // it is about to run: nothing is planned here, so nothing can move between the plan judged and the one that runs.
    #handed({ context, raw }: Asked): Context {
        const shown = shownOf(context);
        return judgedBy(unshown(context), async ({ seen: own = '', steps }) => {
            const seen = await this.#folded({ context, raw }, own);
            if (shown !== seen) {
                throw changed.asking(steps.join('; '), seen);
            }
        });
    }

    // value: the context a plain mark runs the call in, once it is the one of its machine or of its plan as they are now.
    // invariant: the mark of the machine alone holds a call whose own plan says no mark; any other mark is refused, with
    // the one to answer now. A call confirmed by the name of its machine judges its mark itself.
    async held({ context, raw }: Asked): Promise<Context> {
        const machine = aimed(this.#handler.meta(), raw);
        if (byName(this.#handler.meta())) {
            return context;
        }
        if (this.#handler.meta().judges === true) {
            return this.#handed({ context, raw });
        }
        const found = await this.#holding({ context, raw });
        if (found === undefined) {
            const known = await this.#told.known(context, machine).catch(() => '');
            if (known !== '' && shownOf(context) === known) {
                return unshown(context);
            }
            await this.#made(context, machine);
            throw changed.asking(`${machine} changed since it was shown`, known);
        }
        const [plan, own] = found;
        const seen = await this.#folded({ context, raw }, own);
        if (shownOf(context) !== seen) {
            throw changed.asking(plan.steps.join('; '), seen);
        }
        return shownAs(context, own);
    }
}

// invariant: this is the one place a mark is tied to the creation of the machine its act is on, and a word that comes
// back with a mark is held to it, whatever the call. The question or the plan is read again and must be the very one
// shown, on the machine it was shown for. A word with no mark, as a script gives, runs as it is; a call another call
// asks is judged by the first alone.
export function standing(handler: Handler, told: Told): Handler {
    const stands = new Standing(handler, told);
    return {
        invoke: async (context, raw, each) => {
            const meta = handler.meta();
            if (value(context, judgedKey) === true || !(meta.confirms || meta.plans)) {
                return await handler.invoke(context, raw, each);
            }
            const inner = withValue(context, judgedKey, true);
            const asked = { context: inner, raw };
            if (isPlanning(context)) {
                return await stands.plan(asked);
            }
            const shown = shownOf(context);
            if (shown.startsWith(kept)) {
                return await stands.answered(asked, each);
            }
            if (asksPerson(context)) {
                return await stands.ask(asked, each);
            }
            const holds = isMark(shown) && aimed(meta, raw) !== '';
            return await handler.invoke(holds ? await stands.held(asked) : inner, raw, each);
        },
        meta: () => handler.meta(),
    };
}
