import { thisMac } from '../../../../extension/machine.ts';
import type { Handler, Meta, Plan } from '../../../../kernel/call/call.ts';
import { foreseenMark, isPlan } from '../../../../kernel/call/foreseen.ts';
import { field } from '../../../../kernel/call/meta.ts';
import { isPlanning, planning } from '../../../../kernel/call/planning.ts';
import {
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
    marked,
    personAsked,
    shownAs,
    shownOf,
    tells,
    unshown,
    untold,
} from '../../../../kernel/confirmation/known.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { noMachine } from '../../../host/modes.ts';

// value: the creation of the machine a word names, a machine deleted and made again under its name having another.
type Creation = (context: Context, machine: string) => Promise<string>;

const kept = 'kept:';
const doubt = 'doubt:';
const plain = /^[0-9a-f]{16}$/u;
const judgedKey = Symbol('standing.judged');

type Asked = { readonly context: Context; readonly raw: string };

// value: the machine a call is asked on: the one its selector names, This Mac when it is left out, or the one its
// input of that name holds; none for a call that names no machine there.
function aimed(meta: Meta, raw: string): string {
    const selector = meta.inputs.find((one) => one.on);
    const input = selector ?? meta.inputs.find((one) => one.name === 'machine' && !one.many);
    if (input === undefined) {
        return '';
    }
    return field(raw, input.name) || (selector === undefined ? '' : thisMac);
}

const waiting = new Set([nameNeeded.code, needed.code, wordNeeded.code]);

type Each = Parameters<Handler['invoke']>[2];

// value: one question: what it is about, the mark of the machine it is on, and that mark with the one of what it says.
type Question = {
    readonly machine: string;
    readonly refusal: FailureError;
    readonly seen: string;
};

class Standing {
    readonly #creation: Creation;
    readonly #handler: Handler;

    constructor(handler: Handler, creation: Creation) {
        this.#creation = creation;
        this.#handler = handler;
    }

    // invariant: a machine that is not there is told as such, so one made since is another; a creation that cannot be
    // read, or says no time, tells no machine from the next, and the call is refused rather than made on a doubt.
    async #made(context: Context, machine: string): Promise<string> {
        if (machine === '') {
            return '';
        }
        let creation = '';
        try {
            creation = await this.#creation(context, machine);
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
        return meta.names === 'machine' ? seen : marked([made, seen]);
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
        const byMachine = refusal.mode.code === nameNeeded.code && meta.names === 'machine';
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

    // value: the context the mark of a plan runs the call in, once that plan is the same as it was.
    async held({ context, raw }: Asked): Promise<Context> {
        const found = await this.#planned({ context: unshown(wordless(context)), raw });
        if (found === undefined) {
            return context;
        }
        const [plan, own] = found;
        const seen = await this.#folded({ context, raw }, own);
        if (this.#handler.meta().names === 'machine') {
            return context;
        }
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
export function standing(handler: Handler, creation: Creation): Handler {
    const stands = new Standing(handler, creation);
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
            const holds = plain.test(shown) && meta.plans && aimed(meta, raw) !== '';
            return await handler.invoke(holds ? await stands.held(asked) : inner, raw, each);
        },
        meta: () => handler.meta(),
    };
}
