import { silent } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { ending, startIn, starting } from '../../contract/bounded.ts';
import { briefly, uncancelled } from './briefly.ts';
import { modesOf, restingOf } from './unanswered.ts';

const worded = (piece: string): boolean => /\S/u.test(piece);

// value: which start of its machine a program began in, and its folder there, the first line that is heard of it.
export class Began {
    #said = '';
    #spoke = false;
    #paired = false;

    // value: whether this is the first the machine says.
    heard(piece: string): boolean {
        const first = this.#said === '';
        if (this.#said.includes('\n')) {
            this.#spoke ||= worded(piece);
        } else {
            this.#said += piece;
            this.#spoke = this.#said.split('\n').slice(1).some(worded);
        }
        return first;
    }

    // value: whether its program said anything after that first line.
    get spoke(): boolean {
        return this.#spoke;
    }

    // value: whether this is the first time its page is named and its code is not.
    pairs(lacksCode: boolean): boolean {
        const first = lacksCode && !this.#paired;
        this.#paired ||= lacksCode;
        return first;
    }

    #start(): ReturnType<typeof startIn> {
        const [line = '', ...more] = this.#said.split('\n');
        return more.length === 0 ? undefined : startIn(line);
    }

    // value: whether the machine left that start: it is stopped, says another one, or says none in its time, as one
    // between the two. One whose agent fell silent, that cannot be asked for another reason, or
    // whose words name no start proves nothing.
    async left(context: Context, machine: Machine, why?: unknown): Promise<boolean> {
        const start = this.#start();
        const cut = context.signal.aborted || modesOf(why).includes(silent);
        if (start === undefined || cut || !machine.guest()) {
            return false;
        }
        const now = await briefly(context, async (own) => await machine.run(own, ...starting));
        if ('why' in now) {
            return now.late || restingOf(now.why) === 'stopped';
        }
        const name = startIn(now.answer.output)?.name;
        return name !== undefined && name !== start.name;
    }

    // invariant: a program is over by the word of its machine alone, whatever was cancelled: it is asked to end once more,
    // and its folder is no more, or the machine is stopped. One that was never heard asked nothing of a person.
    async over(context: Context, machine: Machine): Promise<boolean> {
        const folder = this.#start()?.folder;
        if (folder === undefined) {
            return this.#said === '';
        }
        const told = await briefly(
            uncancelled(context),
            async (own) => await machine.run(own, ...ending(folder)),
        );
        return 'why' in told ? restingOf(told.why) === 'stopped' : told.answer.exit === 0;
    }
}
