import { hearingOn, progressOf, withCancel } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { bounded, ended } from '../../contract/bounded.ts';
import type { Provider } from '../../contract/provider.ts';
import { codeExpired, machineEnded, machineFailed, strayed } from '../../contract/signins.ts';
import { Asking, elsewhere } from '../domain/asking.ts';
import { Began } from './began.ts';
import { unanswered } from './unanswered.ts';

// value: how long a provider's program has to ask a person for something, in milliseconds.
const quiet = 60_000;
// value: how long a machine that is starting has to answer before that, longer than the longest start seen.
const waking = 330_000;

// invariant: the program of a sign-in is ended by its machine when it names a page its entry does not allow, asks
// nothing in a minute, counted from when the machine answers, or waits longer than its code lasts, and when the act is
// cancelled. What it says is heard as it comes for the page and the code alone. It has an end of its own in the machine
// too, no later than its code's, so one an engine killed left behind waits for nobody. A failure says its command and
// its exit, never a word it printed.
export async function signedAt(context: Context, machine: Machine, one: Provider): Promise<void> {
    const { asks = { lasts: 0, pages: [] }, label, name, 'sign-in': command } = one;
    const said = `${machine.name()}: \`${command.join(' ')}\``;
    const [own, end] = withCancel(context);
    const asking = new Asking(asks);
    const began = new Began();
    const over: { late: Error; why?: Error } = {
        late: machineFailed.of(`${machine.name()}: the machine did not answer in its time`),
    };
    const stop = (why: Error): void => {
        over.why ??= why;
        end();
    };
    const asked = (piece: string): number | undefined => {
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
    const hear = (piece: string): number | undefined => {
        if (!began.heard(piece)) {
            return asked(piece);
        }
        over.late = machineFailed.of(`${said} asked nothing of a person in a minute`);
        return asked(piece) ?? quiet;
    };
    const spent = (): void => {
        stop(over.late);
    };
    const failure = async (why: Error, cause?: unknown): Promise<Error> =>
        over.why ??
        ((await began.left(context, machine, cause)) ? machineEnded.of(machine.name()) : why);
    let exit = 0;
    try {
        const heard = hearingOn(own, { hear, spent, within: waking });
        ({ exit } = await machine.run(heard, ...bounded(Math.max(asks.lasts, 60), command)));
    } catch (error) {
        throw await failure(unanswered(machine, error), error);
    }
    if (over.why !== undefined || exit === ended) {
        throw over.why ?? over.late;
    }
    if (exit !== 0) {
        throw await failure(machineFailed.of(`${said} answered exit ${String(exit)}`));
    }
}
