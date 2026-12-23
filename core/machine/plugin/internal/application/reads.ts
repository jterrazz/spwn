import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { sharedOf } from '../../../../kernel/confirmation/sharing.ts';
import type { Archive } from './archive.ts';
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

// value: where the handle a plan reads a machine by says whose readings it is.
const handle = Symbol('the readings of a handle');

// invariant: one plan asks a machine each question once, and keeps its answer for that plan alone. A question that
// could not be asked is no answer, and is asked again. The first question asked of a kind foreseen asks every one of
// that kind still open with it, so a plan that never asks one asks none. A step never runs through here, and a handle
// kept past its plan (`over`) asks the machine itself, so an apply is never told what a plan read.
export class Reads {
    // value: apt's lists, one archive for every key of the plan.
    lists: Archive | undefined;
    readonly machine: Machine;
    // value: how many names each manager that failed a read of several is asked together, by its key.
    readonly together = new Map<string, number>();
    readonly #asked: Machine;
    readonly #answers = new Map<string, Promise<Ran>>();
    readonly #foreseen = new Set<Foreseen>();
    readonly #over: () => boolean;
    #library: Library | undefined;

    constructor(machine: Machine, over: () => boolean = () => false) {
        this.#asked = machine;
        this.#over = over;
        const run: Machine['run'] = async (context, ...words) => await this.#answer(context, words);
        const own = new Map<string | symbol, unknown>([
            ['run', run],
            [handle, this],
        ]);
        this.machine = new Proxy(machine, {
            get: (of, name): unknown => {
                const held: unknown = Reflect.get(of, name, of);
                return own.get(name) ?? (typeof held === 'function' ? held.bind(of) : held);
            },
        });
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
        if (this.#over()) {
            return await this.#asked.run(context, ...words);
        }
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

// value: the readings of a machine: those of the handle given, those the keys of the plan share, or fresh ones for a
// plan asked alone.
export function readsOf(context: Context, machine: Machine): Reads {
    const plan = sharedOf(context);
    const own: unknown = Reflect.get(machine, handle);
    const held = own instanceof Reads ? own : plan?.kept.get(machine);
    if (held instanceof Reads) {
        return held;
    }
    const reads = new Reads(machine, () => plan?.over === true);
    plan?.kept.set(machine, reads);
    return reads;
}
