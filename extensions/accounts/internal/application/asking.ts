import { hearingOn, progressOf, withCancel } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { bounded, ended } from '../../contract/bounded.ts';
import type { Provider } from '../../contract/provider.ts';
import { codeExpired, machineFailed, strayed } from '../../contract/signins.ts';
import { Asking, elsewhere } from '../domain/asking.ts';
import { unanswered } from './unanswered.ts';

// value: how long a provider's program has to ask a person for something, in milliseconds.
const quiet = 60_000;

// invariant: the program of a sign-in is ended by its machine when it names a page its entry does not allow, asks
// nothing in a minute, or waits longer than its code lasts, and when the act is cancelled. What it says is heard as it
// comes for the page and the code alone. It has an end of its own in the machine too, no later than its code's, so one an
// engine killed left behind waits for nobody. A failure says its command and its exit, never a word it printed.
export async function signedAt(context: Context, machine: Machine, one: Provider): Promise<void> {
    const { asks = { lasts: 0, pages: [] }, label, name, 'sign-in': command } = one;
    const said = `${machine.name()}: \`${command.join(' ')}\``;
    const [own, end] = withCancel(context);
    const asking = new Asking(asks);
    const over: { late: Error; why?: Error } = {
        late: machineFailed.of(`${said} asked nothing of a person in a minute`),
    };
    const stop = (why: Error): void => {
        over.why ??= why;
        end();
    };
    const hear = (piece: string): number | undefined => {
        const found = over.why === undefined ? asking.told(piece) : undefined;
        if (found === elsewhere) {
            stop(strayed.of(name));
            return undefined;
        }
        if (found === undefined) {
            return undefined;
        }
        progressOf(context).step(`sign in at ${label}`);
        progressOf(context).show?.(found);
        over.late = codeExpired.of(name);
        return asks.lasts * 1000;
    };
    const spent = (): void => {
        stop(over.late);
    };
    let exit = 0;
    try {
        const heard = hearingOn(own, { hear, spent, within: quiet });
        ({ exit } = await machine.run(heard, ...bounded(Math.max(asks.lasts, 60), command)));
    } catch (error) {
        throw over.why ?? unanswered(machine, error);
    }
    if (over.why !== undefined) {
        throw over.why;
    }
    if (exit === ended) {
        throw over.late;
    }
    if (exit !== 0) {
        throw machineFailed.of(`${said} answered exit ${String(exit)}`);
    }
}
