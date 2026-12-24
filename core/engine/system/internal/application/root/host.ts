import { isWithheld } from '../../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { rootRefused } from '../../../contract/errors.ts';
import type { Admin, Authorized, Child, RootPort, Start } from '../../../contract/root.ts';
import type { Held } from './held.ts';
import { HostRoot } from './hosted.ts';
import { question, sound, unasked, unwatched } from './steps.ts';
import { toWire } from './wire.ts';

// value: root on a host, the owner's Mac or one he added: one authorization per plan, asked of the owner through the
// program that draws the question, held by a child started for that plan alone, and given back at the plan's end.
// Nothing is installed, no rule of sudo is edited, and no password is kept. `start` starts the child of one plan;
// `askpass` is the program sudo runs to ask the owner, handed the question as its one word, whose answer it reads: the
// face that draws it names it, and none is no face that asks, so every plan is refused, saying no face draws it.
export class Host implements RootPort {
    readonly #askpass: string;
    readonly #held: Held;
    readonly #start: Start | undefined;

    constructor(held: Held, start: Start | undefined, askpass: string) {
        this.#askpass = askpass;
        this.#held = held;
        this.#start = start;
    }

    // invariant: the engine never holds sudo's ticket: without a terminal, sudo keys it to the process that ran it, so
    // it is asked and used by a child started for this plan alone, and it serves no other process, the next engine's
    // `sudo -k` included. A child killed before it gave it back leaves sudo's record of it, valid until sudo's timeout
    // (five minutes by default) for a parent no process has any more. Only one plan holds root at a time; another waits
    // for it to end. The question names every admin step of the plan and its exact command before any runs; it is asked
    // once, and a refusal gives back whatever was given and runs nothing. A run nobody watches, as the night's, whose
    // word is withheld, never asks the owner: it is refused before a child starts, whatever face names a program to ask
    // through (ADR-027 of the product, "by day only").
    async authorize(context: Context, steps: readonly Admin[]): Promise<Authorized> {
        sound(steps);
        if (isWithheld(context)) {
            throw rootRefused.of(unwatched(steps));
        }
        const start = this.#start;
        if (this.#askpass === '' || start === undefined) {
            throw rootRefused.of(unasked(steps));
        }
        try {
            await this.#held.take(context.signal);
        } catch (error) {
            throw rootRefused.because(question(steps), error);
        }
        let child: Child;
        try {
            child = await start(context);
        } catch (error) {
            this.#held.release();
            throw rootRefused.because(question(steps), error);
        }
        const given = new HostRoot(child, this.#held, steps);
        try {
            const told = await given.ask({ askpass: this.#askpass, steps: toWire(steps) });
            if (told.refused === true) {
                throw new Error('the owner did not give the rights');
            }
        } catch (error) {
            try {
                await given.end();
            } catch {
                throw rootRefused.because(question(steps), error);
            }
            throw rootRefused.because(question(steps), error);
        }
        return given;
    }
}
