import type { Handler } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import { unknown } from '@spwn/core/kernel/command/modes';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import { closed } from '../../../application/gateway/engine.ts';
import type { Answer, Engine } from '../../../application/gateway/engine.ts';

// value: what was recalled for one command: the calls, and the letting go of what they hold.
export type Recalled = { readonly calls: readonly Handler[]; readonly done: () => void };

// value: what answers a command declared `closed` with no engine: the calls the program answers by itself, each
// recalled for one command and let go after it. `calls` is every call of the program, which the words are routed by
// before anything is recalled; `recalled` the names of the ones it recalls; `unheld` the names of the ones that answer
// as they are, nothing recalled and no lock taken.
export class Alone implements Engine {
    readonly calls: readonly Handler[];
    readonly excepted: Readonly<Record<string, string>>;
    readonly name: string;
    readonly recall: (context: Context) => Promise<Recalled>;
    readonly recalled: readonly string[];
    readonly unheld: readonly string[];

    constructor(alone: {
        readonly calls: readonly Handler[];
        readonly excepted: Readonly<Record<string, string>>;
        readonly name: string;
        readonly recall: (context: Context) => Promise<Recalled>;
        readonly recalled: readonly string[];
        readonly unheld?: readonly string[];
    }) {
        this.calls = alone.calls;
        this.excepted = alone.excepted;
        this.name = alone.name;
        this.recall = alone.recall;
        this.recalled = alone.recalled;
        this.unheld = alone.unheld ?? [];
    }

    // invariant: only the calls recalled, and the ones of the program that answer unheld, answer, under the
    // declarations they carry, and what was recalled is let go once the command is answered; a command none of them
    // answers is closed, as it is with no engine. The words are routed first by every call of the program, and a
    // command that reaches no call it recalls is closed before anything is recalled, so before the lock of the engine
    // is taken.
    async ask(
        context: Context,
        words: readonly string[],
        each: (answer: Answer) => void,
    ): Promise<void> {
        const [named, found] = new Program({
            calls: this.calls,
            excepted: this.excepted,
            name: this.name,
        }).named(words);
        if (found && this.unheld.includes(named)) {
            await this.answered(context, this.calls, words, each);
            return;
        }
        if (!found || !this.recalled.includes(named)) {
            throw closed;
        }
        const recalled = await this.recall(context);
        try {
            await this.answered(context, recalled.calls, words, each);
        } finally {
            recalled.done();
        }
    }

    private async answered(
        context: Context,
        calls: readonly Handler[],
        words: readonly string[],
        each: (answer: Answer) => void,
    ): Promise<void> {
        try {
            await new Program({ calls, excepted: this.excepted, name: this.name }).answer(
                context,
                words,
                each,
            );
        } catch (error) {
            if (from(error).mode.code === unknown.code) {
                throw closed;
            }
            throw error;
        }
    }
}
