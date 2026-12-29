import type { Context } from '@spwn/core/kernel/confirmation/context';
import { pasted } from '@spwn/core/kernel/step/pasted';

import type { Answer } from '../gateway/engine.ts';
import type { Output, Refusal } from '../gateway/output.ts';
import type { Composed } from './composed.ts';
import { asksHelp, flagged } from './options.ts';
import { field, prepareLogin, reachedOf, words } from './reach.ts';
import type { Seated } from './reach.ts';
import { say } from './refused.ts';

type Signing = Pick<
    Composed,
    | 'data'
    | 'drawn'
    | 'engine'
    | 'login'
    | 'name'
    | 'named'
    | 'needsTerminal'
    | 'questions'
    | 'seat'
>;

// value: the call a person answers at their terminal, and the switch that says one is there.
const signInCall = 'accounts.sign-in';
const there = '--attended';

// value: the exit ssh keeps for itself: it reached no machine, or lost it. A program run by `login` never ends so.
const unreached = 255;

function says(word: string): boolean {
    return word === there || word.startsWith(`${there}=`);
}

function signsIn(ports: Pick<Composed, 'named'>, args: readonly string[]): boolean {
    const [call, found] = ports.named?.(args) ?? ['', false];
    return found && call === signInCall && !asksHelp(args);
}

// invariant: `--json` is a program's reader, so no session opens under it, whoever sits there.
function sitting(ports: Signing, out: Output): ports is Seated & Signing {
    const { drawn, login, seat } = ports;
    return out === drawn && login !== undefined && seat?.here() === true;
}

// invariant: what to type next after a refused sign-in names the service and the machine this one named, so that it is
// pasted as it is. A word that was not given keeps its place.
export function spelling(
    ports: Pick<Composed, 'named'>,
    out: Output,
    args: readonly string[],
    machine: string,
): Output {
    if (!signsIn(ports, args)) {
        return out;
    }
    const service = args[args.indexOf('sign-in') + 1] ?? '';
    const spelled = (refusal: Refusal): Refusal => ({
        ...refusal,
        repair: refusal.repair
            .replaceAll('<service>', () =>
                service === '' || service.startsWith('-') ? '<service>' : pasted(service),
            )
            .replaceAll('<machine>', () => (machine === '' ? '<machine>' : pasted(machine))),
        ...(refusal.because === undefined ? {} : { because: spelled(refusal.because) }),
    });
    return {
        answer: (one, undone) => {
            out.answer(one, undone);
        },
        refuse: (refusal) => {
            out.refuse(spelled(refusal));
        },
    };
}

// value: a sign-in to open at this terminal, as the engine answered it: the machine, the service by its key and its
// name, and the words of the entry that declares it.
type Held = {
    readonly key: string;
    readonly machine: string;
    readonly service: string;
    readonly words: readonly string[];
};

// value: the sign-in an answer asks this terminal to open; none for any other answer.
function heldBy(answer: Answer): Held | undefined {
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

// invariant: the engine is asked once the service is over, which is how it learns what nobody but this terminal saw. It is
// asked every sign-in of the machine, the one answer a window shows and watches, so that window is told as well: a read of
// this service alone is another answer, which nobody watches.
async function isIn(
    ports: Pick<Composed, 'engine'>,
    context: Context,
    { key, machine }: Held,
): Promise<boolean> {
    let document: unknown;
    try {
        const asked = ['accounts', 'list', '--on', machine];
        await ports.engine?.ask(context, asked, (answer) => {
            ({ document } = answer);
        });
    } catch {
        return false;
    }
    const found: unknown =
        typeof document === 'object' && document !== null
            ? Reflect.get(document, 'signins')
            : undefined;
    return (
        Array.isArray(found) &&
        found.some((one) => field(one, 'provider') === key && field(one, 'state') === 'signed-in')
    );
}

// invariant: the words come from the entry the engine read, never from what was typed. They run through the system's
// own ssh as `machines exec` does, so a machine that stopped, was deleted or is not pinned is refused by the engine
// before ssh runs, and what the service says and is told passes between the machine and this terminal alone. The exit
// is the service's, and the last sentence says it signed in only when the machine then says so, without the account.
async function signed(
    ports: Pick<Signing, 'engine' | 'name'> & Seated,
    context: Context,
    opening: Held,
): Promise<number> {
    const { name = '', seat } = ports;
    const got = await reachedOf(ports, context, [
        'machines',
        'exec',
        opening.machine,
        '--',
        ...opening.words,
    ]);
    const run = prepareLogin(ports, context, got, opening.words, true);
    const { key, machine, service } = opening;
    seat.tell(
        `Signing ${machine} in to ${service}. Answer it here: nothing of what is said is kept.`,
    );
    const exit = await run();
    if (exit === unreached) {
        seat.tell(
            `ssh did not reach ${machine}, or lost it before the sign-in to ${service} ended. Once the machine answers, run it again: ${name} accounts sign-in ${key} --on ${pasted(machine)}`,
        );
        return exit;
    }
    if (await isIn(ports, context, opening)) {
        seat.tell(`${machine} is signed in to ${service}.`);
        return exit;
    }
    seat.tell(
        `The sign-in to ${service} is over. To know how it ended, go back to the window or run: ${name} accounts list --service ${key} --on ${pasted(machine)}`,
    );
    return exit;
}

// invariant: with a person at the terminal and `--json`, what keeps a sign-in from opening is `--json`, whose answer a
// program reads, and the refusal says so; any other refusal is told as it is.
function telling(ports: Pick<Composed, 'questions'>, out: Output): Output {
    const { questions = [] } = ports;
    return {
        answer: (one) => {
            out.answer(one);
        },
        refuse: (refusal) => {
            out.refuse(
                questions.some(
                    (one) => one.call === signInCall && one.refused.code === refusal.code,
                )
                    ? {
                          ...refusal,
                          repair: 'run it again without --json',
                          when: 'this service asks its questions of a person, and --json gives the answer to a program',
                      }
                    : refusal,
            );
        },
    };
}

// invariant: a sign-in is asked as any other command, and one that needs a person is refused by the engine and asked
// again once a person is found here (`asked`), as every question of the command line is; with nobody here, or read by a
// program, that refusal stands. This step opens at the terminal what the engine then answers, and no more. Words that say
// by themselves that a person is here, where none is, are refused before the engine is asked.
export async function signing(
    ports: Signing,
    {
        context,
        out,
        args,
    }: { readonly context: Context; readonly out: Output; readonly args: readonly string[] },
    send: {
        readonly data: (output: Output, words: readonly string[]) => Promise<number>;
        readonly terminal: (drawn: Output) => Promise<number>;
        readonly failed: (error: unknown) => Promise<number>;
    },
): Promise<number | undefined> {
    if (!signsIn(ports, args)) {
        return undefined;
    }
    const { data, needsTerminal, seat } = ports;
    const [flags, forwarded] = flagged(args);
    if (out === data && seat?.here() === true) {
        return await send.data(telling(ports, out), [
            ...flags.filter((word) => !says(word)),
            ...forwarded,
        ]);
    }
    if (!sitting(ports, out)) {
        return flags.some(says) ? say(out, needsTerminal, 'refused') : undefined;
    }
    const openings: Held[] = [];
    const holding: Output = {
        answer: (one, undone) => {
            const found = heldBy(one);
            if (found === undefined) {
                out.answer(one, undone);
                return;
            }
            openings.push(found);
        },
        refuse: (refusal) => {
            out.refuse(refusal);
        },
    };
    const exit = await send.terminal(holding);
    const [opening] = openings;
    if (opening === undefined || exit !== 0) {
        return exit;
    }
    try {
        return await signed(ports, context, opening);
    } catch (error) {
        return await send.failed(error);
    }
}
