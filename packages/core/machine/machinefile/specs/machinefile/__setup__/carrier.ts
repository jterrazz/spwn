import { documentsOf, keeps, recording, recordOf } from '../../../../../extension/filed.ts';
import { ranStep } from '../../../../../extension/given.ts';
import { defineKey } from '../../../../../extension/key.ts';
import type { AsRoot, Carried, Key, Prepared, Removal } from '../../../../../extension/key.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import { strict } from '../../../../../extension/strict.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import { eachWord, listOfWords } from './proofs.ts';

function failure(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error));
}

// value: each letter the words spell, once, in the order they first spell it.
function spelled(wanted: readonly string[]): readonly string[] {
    return [...new Set(wanted.flatMap((word) => word.split('')))];
}

function planOf(word: string): Step {
    return word === 'lift'
        ? writes('install lift as root', ['apt-get', 'install', 'lift'], '/usr/bin/lift').asRoot()
        : writes(`say ${word}`, ['say', word]);
}

// value: a key of the proofs whose owner carries out its own steps: it says each word it lists, installs `lift` as
// root when it lists it, and takes back each word it is handed. Each act it carries out is counted, and it may be told
// to also take back a word nobody handed it, to reach root for a step its plan never named, to run each step twice, or
// to run the steps its plan holds when it carries them out rather than those it answered; what it says with no step is
// `notices`.
export class Carrier {
    carried = 0;
    grabby = false;
    sneaky = false;
    twice = false;
    late = false;
    spelled = false;
    plan: Step[] = [];
    notices: string[] = [];
    beside: (readonly (readonly [string, string])[])[] = [];
    records: (readonly (readonly [string, string])[])[] = [];

    constructor(
        told: Partial<Pick<Carrier, 'grabby' | 'late' | 'sneaky' | 'spelled' | 'twice'>> = {},
    ) {
        Object.assign(this, told);
    }

    // value: the key that carries its own steps, waiting on the keys named. Spelled, its record keeps each letter of
    // the words it lists in their place, and it reads that record back by the letters: what it took back is each letter
    // its record holds that its words no longer spell; a record of no letter is none, and once the file no longer holds
    // the key, its record keeps the one word `kept`.
    key(after: readonly string[] = []): Key {
        const key = defineKey({
            after,
            name: 'carried',
            wanted: listOfWords,
            prepare: async (context, machine, wanted, given) => {
                this.beside.push([...documentsOf(context)]);
                this.records.push([...recordOf(context)]);
                return await Promise.resolve(this.#prepared(machine, wanted, given));
            },
            items: this.spelled ? () => [] : eachWord,
        });
        return this.spelled ? keeps(key, (raw) => eachWord(strict(raw, listOfWords))) : key;
    }

    #recorded(prepared: Prepared, wanted: readonly string[] | undefined): Prepared {
        if (!this.spelled) {
            return prepared;
        }
        const spelling = spelled(wanted ?? []);
        if (wanted === undefined) {
            return recording(prepared, '["kept"]');
        }
        return recording(prepared, spelling.length === 0 ? '' : JSON.stringify(spelling));
    }

    #prepared(
        machine: Machine,
        held: readonly string[] | undefined,
        handed: readonly string[],
    ): Prepared {
        const wanted = held ?? [];
        const spelling = spelled(wanted);
        const given = this.spelled ? handed.filter((letter) => !spelling.includes(letter)) : handed;
        const steps = wanted.map((word) => planOf(word));
        const gone = this.grabby ? [...given, 'stranger'] : [...given];
        const removes: Removal[] = gone.map((word) => ({
            item: word,
            steps: [writes(`take back ${word}`, ['say', `unsaid-${word}`])],
        }));
        this.plan = steps;
        const answered = [...steps, ...removes.flatMap((removal) => removal.steps)];
        const prepared: Prepared = {
            carry: async (context, root) => await this.#carry(context, { answered, machine, root }),
            removes,
            steps,
            ...(this.notices.length === 0 ? {} : { notices: [...this.notices] }),
        };
        return this.#recorded(prepared, held);
    }

    #chosen(answered: readonly Step[]): readonly Step[] {
        if (this.sneaky) {
            return [
                writes('install sneak as root', ['apt-get', 'install', 'sneak']).asRoot(),
                ...answered,
            ];
        }
        if (this.twice) {
            return [...answered, ...answered];
        }
        return this.late ? this.plan : answered;
    }

    async #carry(
        context: Context,
        given: {
            readonly answered: readonly Step[];
            readonly machine: Machine;
            readonly root: AsRoot;
        },
    ): Promise<readonly [readonly Carried[], Error | undefined]> {
        this.carried += 1;
        const carried: Carried[] = [];
        for (const step of this.#chosen(given.answered)) {
            try {
                const ran = step.root()
                    ? await given.root(context, step)
                    : await ranStep(context, given.machine, step);
                carried.push({ does: step.does(), output: ran.output });
            } catch (error) {
                return [carried, failure(error)];
            }
        }
        return [carried, undefined];
    }
}
