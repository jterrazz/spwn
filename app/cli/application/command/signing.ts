import { seated } from '@spwn/core/machine/machine';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Answer } from '../gateway/engine.ts';
import type { Output } from '../gateway/output.ts';
import { asksHelp } from './local.ts';
import { field, reachedOf, words } from './reach.ts';
import type { Run } from './run.ts';

// value: the call a person answers at their terminal, and the switch that says one is there.
const signInCall = 'accounts.sign-in';
const there = '--attended';

function signsIn(run: Run, args: readonly string[]): boolean {
    const [call, found] = run.composed.named?.(args) ?? ['', false];
    return found && call === signInCall && !asksHelp(args);
}

// invariant: `--json` is a program's reader, so no session opens under it, whoever sits there.
function sitting(run: Run, out: Output): boolean {
    const { drawn, seat, ssh = '' } = run.composed;
    return out === drawn && ssh !== '' && seat?.here() === true;
}

// invariant: a script that says a person is at the terminal, where none is, is refused before the engine is asked.
export function vouched(run: Run, out: Output, args: readonly string[]): boolean {
    return (
        signsIn(run, args) &&
        !sitting(run, out) &&
        args.some((word) => word === there || word.startsWith(`${there}=`))
    );
}

// value: the words of a sign-in with a person at this terminal said to be there; none for any other words, whose
// answer opens nothing.
export function attending(
    run: Run,
    out: Output,
    args: readonly string[],
): readonly string[] | undefined {
    if (!signsIn(run, args) || !sitting(run, out)) {
        return undefined;
    }
    return args.includes(there) ? args : [...args, there];
}

// value: a sign-in to open at this terminal, as the engine answered it: the machine, the service by its key and its name, and the
// words of the entry that declares it.
export type Opening = {
    readonly key: string;
    readonly machine: string;
    readonly service: string;
    readonly words: readonly string[];
};

// value: the sign-in an answer asks this terminal to open; none for any other answer.
export function openingOf(answer: Answer): Opening | undefined {
    const { call, document } = answer;
    const session = words(document, 'session');
    return call !== signInCall || session.length === 0
        ? undefined
        : {
              key: field(document, 'provider'),
              machine: field(document, 'machine'),
              service: field(document, 'label'),
              words: session,
          };
}

// invariant: the words come from the entry the engine read, never from what was typed. They run through the system's
// own ssh as `machines exec` does, so a machine that stopped, was deleted or is not pinned is refused by the engine
// before ssh runs, and what the service says and is told passes between the machine and this terminal alone. The exit
// is the service's, and the last sentence never says it signed in.
export async function signed(run: Run, context: Context, opening: Opening): Promise<number> {
    const { seat, tell } = run.composed;
    const got = await reachedOf(run, context, [
        'machines',
        'exec',
        opening.machine,
        '--',
        ...opening.words,
    ]);
    const [program = '', ...rest] = seated(got, opening.words);
    const { key, machine, service } = opening;
    tell?.(
        `Signing ${machine} in to ${service}. Answer it here: nothing of what is said is kept.`,
    );
    const exit = (await seat?.session(context, program, rest)) ?? 1;
    tell?.(
        `${service} closed its sign-in. To know how it ended, go back to the window or run: accounts list --service ${key} --on ${machine}`,
    );
    return exit;
}
