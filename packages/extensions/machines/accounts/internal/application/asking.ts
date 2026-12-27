import { hearingOn, noted, progressOf, withCancel } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { bounded, ended } from '../../contract/bounded.ts';
import type { Provider } from '../../contract/provider.ts';
import {
    codeExpired,
    machineEnded,
    machineFailed,
    notEnded,
    signInFailed,
    strayed,
    wordsUnknown,
} from '../../contract/signins.ts';
import { Asking, elsewhere } from '../domain/asking.ts';
import { Began } from './began.ts';
import { briefly } from './briefly.ts';
import { modesOf, unanswered } from './unanswered.ts';

// value: how long a provider's program has to ask a person for something, in milliseconds.
const quiet = 60_000;
// value: how long it has to say its code once it named its page: it says both at once.
const paired = 5000;
// value: how long a machine that is starting has to answer before that, longer than the longest start seen.
const waking = 330_000;

// value: what a shell answers for a program it cannot run, or does not find.
const unrun: ReadonlySet<number> = new Set([126, 127]);

// invariant: a code is shown to the person and goes nowhere else: a program that would copy it to the clipboard of the
// machine is asked not to, by the flag its entry names, given only where its own help knows it: another version refuses it.
async function commandOf(
    context: Context,
    machine: Machine,
    one: Provider,
): Promise<readonly string[]> {
    const { asks: { uncopied } = {}, 'sign-in': command } = one;
    if (uncopied === undefined) {
        return command;
    }
    const help = await briefly(
        context,
        async (own) => await machine.run(own, ...command, '--help'),
    );
    const [flag = uncopied] = uncopied.split('=');
    return 'answer' in help && help.answer.output.includes(flag) ? [...command, uncopied] : command;
}

// value: why a program that asked a person for nothing is ended: it said something no word of its entry reads, or nothing.
function unasked({ spoke }: Began, said: string): Error {
    return spoke
        ? wordsUnknown.of(said)
        : machineFailed.of(`${said} asked nothing of a person in a minute`);
}

type Over = { late: () => Error; why?: Error };

// invariant: the program of a sign-in is ended by its machine when it names a page its entry does not allow, asks
// nothing in a minute, counted from when the machine answers, names its page and no code its entry describes, or waits
// longer than its code lasts, and when the act is
// cancelled. What it says is heard as it comes for the page and the code alone. It has an end of its own in the machine
// too, with its starter, whatever ends that one, this engine's death among it, and no later than its code's. A refusal
// that cut it is said once the machine confirmed that it is over, and says so when it did not. A failure says its
// command and its exit, never a word it printed.
export async function signedAt(context: Context, machine: Machine, one: Provider): Promise<void> {
    const { asks = { lasts: 0, pages: [] }, label, name, 'sign-in': command } = one;
    noted(context, `sign-in to ${label}`);
    const at = machine.name();
    const said = `${at}: \`${command.join(' ')}\``;
    const [own, end] = withCancel(context);
    const asking = new Asking(asks);
    const began = new Began();
    const over: Over = { late: () => machineFailed.of(`${at}: it did not answer in its time`) };
    const stop = (why: Error): void => {
        over.why ??= why;
        end();
    };
    const asked = (piece: string): number | undefined => {
        const found = over.why === undefined ? asking.told(piece) : undefined;
        if (found === elsewhere) {
            stop(strayed.of(name));
        }
        if (found === undefined || found === elsewhere) {
            return began.pairs(asking.lacksCode) ? paired : undefined;
        }
        progressOf(context).step(`sign in at ${label}`);
        progressOf(context).show?.(found);
        over.late = () => codeExpired.of(name);
        return asks.lasts * 1000;
    };
    const hear = (piece: string): number | undefined => {
        const first = began.heard(piece);
        if (!first) {
            return asked(piece);
        }
        over.late = () => unasked(began, said);
        return asked(piece) ?? quiet;
    };
    const spent = (): void => {
        stop(over.late());
    };
    const failure = async (why: Error, cause?: unknown): Promise<Error> =>
        (await began.left(context, machine, cause)) ? machineEnded.of(machine.name()) : why;
    const cut = async (why: Error): Promise<Error> =>
        (await began.over(context, machine)) ? why : notEnded.because(`${name} on ${at}`, why);
    let exit = 0;
    try {
        const ran = await commandOf(own, machine, one);
        const heard = hearingOn(own, { hear, holds: true, spent, within: waking });
        ({ exit } = await machine.run(heard, ...bounded(Math.max(asks.lasts, 60), ran)));
    } catch (error) {
        const why = over.why ?? (await failure(unanswered(machine, error), error));
        throw modesOf(why).includes(machineEnded) ? why : await cut(why);
    }
    if (exit === ended || over.why !== undefined) {
        const why = over.why ?? over.late();
        throw exit === ended ? why : await cut(why);
    }
    if (exit !== 0) {
        const why = `${said} answered exit ${String(exit)}`;
        throw await failure(unrun.has(exit) ? machineFailed.of(why) : signInFailed.of(why));
    }
}
