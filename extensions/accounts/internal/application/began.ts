import { hearingOn, silent, withCancel } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { startIn, starting } from '../../contract/bounded.ts';
import { modesOf, restingOf } from './unanswered.ts';

// value: how long a machine has to say which start it is in, once a sign-in was cut on it, in milliseconds.
const within = 5000;

// value: which start of its machine a program began in, the first line that is heard of it.
export class Began {
    #said = '';

    // value: whether this is the first the machine says.
    heard(piece: string): boolean {
        const first = this.#said === '';
        if (!this.#said.includes('\n')) {
            this.#said += piece;
        }
        return first;
    }

    // value: whether the machine left that start: it is stopped, says another one, or says none in its time, as one
    // between the two. One whose agent fell silent, that cannot be asked for another reason, or
    // value: whose words name no start proves nothing.
    async left(context: Context, machine: Machine, why?: unknown): Promise<boolean> {
        const [line = '', ...more] = this.#said.split('\n');
        const start = more.length === 0 ? undefined : startIn(line);
        const cut = context.signal.aborted || modesOf(why).includes(silent);
        if (start === undefined || cut || !machine.guest()) {
            return false;
        }
        const [own, end] = withCancel(context);
        let late = false;
        const spent = (): void => {
            late = true;
            end();
        };
        try {
            const heard = hearingOn(own, { hear: () => undefined, spent, within });
            const { output } = await machine.run(heard, ...starting);
            const now = startIn(output);
            return now !== undefined && now !== start;
        } catch (error) {
            return late || restingOf(error) === 'stopped';
        }
    }
}
