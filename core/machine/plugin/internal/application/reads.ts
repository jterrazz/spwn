import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { sharedOf } from '../../../../kernel/confirmation/sharing.ts';
import type { Shared } from '../../../../kernel/confirmation/sharing.ts';
import type { Library } from './gateway/gateway.ts';
import { readOnce } from './named.ts';

// value: the words of one question a plan asks a machine as the user, which only reads.
export type Words = readonly string[];

// value: how the questions of one kind still open are asked together: the machine to ask, and what each of them would
// have answered asked alone. One left out is asked alone.
export type Together = (
    context: Context,
    machine: Machine,
    open: readonly Words[],
) => Promise<readonly (readonly [Words, Ran])[]>;

type Foreseen = { readonly open: ReadonlyMap<string, Words>; readonly ask: Together };

function keyOf(words: Words): string {
    return JSON.stringify(words);
}

// value: the machine given, its commands run by `run`.
function answering(machine: Machine, run: Machine['run']): Machine {
    return new Proxy(machine, {
        get: (of, name) => {
            const held: unknown = name === 'run' ? run : Reflect.get(of, name, of);
            return typeof held === 'function' && name !== 'run' ? held.bind(of) : held;
        },
    });
}

// invariant: one plan asks a machine each question once, and keeps its answer for that plan alone. A question that
// could not be asked is no answer, and is asked again. The first question asked of a kind foreseen asks every one of
// that kind still open with it, so a plan that never asks one asks none. A step never runs through here.
export class Reads {
    readonly machine: Machine;
    readonly #asked: Machine;
    readonly #answers = new Map<string, Promise<Ran>>();
    readonly #foreseen = new Set<Foreseen>();
    #library: Library | undefined;

    constructor(machine: Machine) {
        this.#asked = machine;
        this.machine = answering(
            machine,
            async (context, ...words) => await this.#answer(context, words),
        );
    }

    // value: the Library, each plugin read once for the plan.
    library(library: Library): Library {
        this.#library ??= readOnce(library);
        return this.#library;
    }

    foresee(questions: readonly Words[], ask: Together): void {
        const open = new Map(questions.map((words) => [keyOf(words), words] as const));
        if (open.size > 1) {
            this.#foreseen.add({ ask, open });
        }
    }

    async #answer(context: Context, words: Words): Promise<Ran> {
        const key = keyOf(words);
        if (!this.#answers.has(key)) {
            await this.#together(context, key);
        }
        const held = this.#answers.get(key);
        if (held !== undefined) {
            return await held;
        }
        const asked = this.#asked.run(context, ...words);
        this.#answers.set(key, asked);
        try {
            return await asked;
        } catch (error) {
            this.#answers.delete(key);
            throw error;
        }
    }

    async #together(context: Context, key: string): Promise<void> {
        const kind = [...this.#foreseen].find((one) => one.open.has(key));
        if (kind === undefined) {
            return;
        }
        this.#foreseen.delete(kind);
        const open = [...kind.open].filter(([one]) => !this.#answers.has(one));
        const answered = await kind
            .ask(
                context,
                this.machine,
                open.map(([, words]) => words),
            )
            .catch(() => []);
        for (const [words, ran] of answered) {
            this.#answers.set(keyOf(words), Promise.resolve(ran));
        }
    }
}

// value: the readings of each plan still read, by the machine they are of.
const plans = new WeakMap<Shared, Map<Machine, Reads>>();

// value: the readings a machine answers through, by the handle a plan reads it by.
const handles = new WeakMap<Machine, Reads>();

// value: the readings of a machine: those of the handle given, those the keys of the plan share, or fresh ones for a
// plan asked alone.
export function readsOf(context: Context, machine: Machine): Reads {
    const plan = sharedOf(context);
    const shared = plan === undefined ? undefined : (plans.get(plan) ?? new Map<Machine, Reads>());
    const held = handles.get(machine) ?? shared?.get(machine);
    if (held !== undefined) {
        return held;
    }
    const reads = new Reads(machine);
    handles.set(reads.machine, reads);
    if (plan !== undefined && shared !== undefined) {
        plans.set(plan, shared.set(machine, reads));
    }
    return reads;
}
