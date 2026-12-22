import type { Call } from '../../../../extension/command.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { isPlanning } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { apply, follow, unfollow, update } from '../../contract/machinefile.ts';
import type { PreviewInput, Target } from '../../contract/preview.ts';
import type { Foreseen } from '../domain/covering.ts';
import type { Foresee } from './gateway/foresee.ts';

// value: a preview the engine showed, kept to hold a plan to it: what was asked, the file, the target and what it foresaw.
export type Shown = Foreseen & {
    readonly file: string;
    readonly input: PreviewInput;
    readonly target: Target;
};

// value: one press: the preview a machine was created with, the word its create gave beside it, the
// file it was made to follow, its creation, and when.
export type Press = {
    readonly creation: string;
    readonly file: string;
    readonly made: number;
    readonly preview: string;
    readonly word: string;
};

// value: how many previews an engine keeps, the oldest shown forgotten first, and how long a press lasts, one hour.
const most = 32;
export const lasting = 3_600_000;

// invariant: a press lives in the memory of the one engine that made the machine, so another engine, or this one
// started again, knows none; it is one machine's, by its creation, and one preview's. The next act on the machine
// through this brick ends it, whatever that act answers, so a preview is never held to a machine something was applied
// to. It grants nothing: an apply still runs only the plan of the digest it is given, on the word it asks.
export class Presses {
    readonly #presses = new Map<string, Press>();
    readonly #shown = new Map<string, Shown>();
    readonly #words = new Set<string>();

    show(digest: string, shown: Shown): void {
        this.#shown.delete(digest);
        this.#shown.set(digest, shown);
        const [oldest] = this.#shown.keys();
        if (this.#shown.size > most && oldest !== undefined) {
            this.#shown.delete(oldest);
        }
    }

    shown(digest: string): Shown | undefined {
        return this.#shown.get(digest);
    }

    // invariant: a word ties one machine, never two: it is spent by the first create that gives it, before that one makes
    // anything, whatever becomes of it.
    spend(word: string): boolean {
        const fresh = word !== '' && !this.#words.has(word);
        this.#words.add(word);
        return fresh;
    }

    press(machine: string, press: Press): void {
        this.#presses.set(machine, press);
    }

    of(machine: string): Press | undefined {
        return this.#presses.get(machine);
    }

    end(machine: string): void {
        this.#presses.delete(machine);
    }
}

const acts: ReadonlySet<string> = new Set([apply.name, follow.name, unfollow.name, update.name]);

// invariant: an act on a machine ends its press before it runs, so whatever it did, even a step that failed, the preview
// is no longer held to that machine. The plan of an act changes nothing, so it ends none.
export function ending(calls: readonly Call[], presses: Presses | undefined): readonly Call[] {
    return calls.map((call): Call => (machine) => {
        const handler = call(machine);
        if (!acts.has(handler.meta().name)) {
            return handler;
        }
        return {
            invoke: async (context, raw, each) => {
                if (!isPlanning(context)) {
                    presses?.end(machine.name());
                }
                return await handler.invoke(context, raw, each);
            },
            meta: () => handler.meta(),
        };
    });
}

// invariant: a create that names a preview presses the machine it just made, once it follows the file; one that names
// none ends the press a machine of that name had, so no creation inherits another's.
export async function pressed(
    context: Context,
    seer: (Foresee & { readonly presses: Presses }) | undefined,
    machine: Machine,
    of: Pick<Press, 'file' | 'preview' | 'word'>,
): Promise<void> {
    const name = machine.name();
    seer?.presses.end(name);
    if (seer === undefined || of.preview === '') {
        return;
    }
    const creation = await seer.creation(context, name);
    seer.presses.press(name, { ...of, creation, made: seer.now().getTime() });
}
