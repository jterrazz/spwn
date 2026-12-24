import { openOf } from '@spwn/core/engine/engine/contract/open';
import { desktopKey } from '@spwn/core/engine/engine/contract/preferences';
import {
    here,
    noMachine,
    noneBefore,
    noTerminal,
    useOf,
} from '@spwn/core/engine/engine/contract/use';
import type { Choice, Used } from '@spwn/core/engine/engine/contract/use';
import { bind } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';

import { UnopenedError } from '../gateway/engine.ts';
import type { Message, Output } from '../gateway/output.ts';
import { BrokenError, terminalName } from '../gateway/uses.ts';
import type { Uses } from '../gateway/uses.ts';
import { known } from './existing.ts';
import { answeredHere } from './local.ts';
import { refuse, say } from './refused.ts';
import type { Run } from './run.ts';
import { back, nameless } from './unnamed.ts';
import { refusedBefore } from './unopened.ts';

// value: when a choice was made, in UTC; the start of time when it says no time RFC 3339 reads.
export function chosenAt(choice: Choice): Date {
    const at = Date.parse(choice.since ?? '');
    return new Date(Number.isNaN(at) ? 0 : at);
}

// value: a time in RFC 3339, to the second, in UTC.
function rfc3339(at: Date): string {
    return `${at.toISOString().slice(0, 19)}Z`;
}

// value: what `use` says with no name to keep a machine by.
const nowhere: Used = { before: '', machine: here, since: '', terminal: '' };

// value: a choice as `use` says it: This Mac for no machine, and when it was chosen, empty for a terminal that chose
// none.
function said(terminal: string, choice: Choice | undefined): Used {
    if (choice === undefined) {
        return { before: '', machine: here, since: '', terminal };
    }
    return {
        before: choice.before === undefined || choice.before === '' ? here : choice.before,
        machine: choice.machine === undefined || choice.machine === '' ? here : choice.machine,
        since: rfc3339(chosenAt(choice)),
        terminal,
    };
}

// invariant: a command that runs in no terminal has no `use`: bare, it answers This Mac, where every command it types
// runs, and a machine named is refused before anything is read. Bare, `use` answers the machine the terminal uses,
// This Mac when it chose none. A machine named is kept as it is typed, This Mac as no machine, once it is known to be
// there; `-` takes the one used before, by its new name when it was renamed, which the machine it leaves becomes in
// turn, and is refused when the terminal used no other. The choice is kept whole. A choice that is not whole is
// refused bare, and is replaced by the machine named: `-` and This Mac both bring the terminal back to This Mac, since
// the one used before cannot be read either.
async function chose(run: Run, context: Context, typed: string): Promise<Used> {
    const { now = () => new Date(), uses } = run.composed;
    let terminal = '';
    try {
        terminal = (await run.composed.terminal?.()) ?? '';
    } catch (error) {
        await nameless(run, context, typed, error);
        return nowhere;
    }
    if (!terminalName.test(terminal) || uses === undefined) {
        if (typed === '') {
            return nowhere;
        }
        throw noTerminal.of(terminal);
    }
    if (typed === '') {
        return said(terminal, await uses.read(context, terminal));
    }
    const { kept, lost } = await leaving(uses, context, terminal);
    const named = machineFor(lost && typed === back ? here : typed, kept, terminal);
    const machine = typed === back ? await current(uses, context, named) : named;
    await judged(run, context, machine);
    const next = choiceOf(machine, kept, now());
    await uses.write(context, terminal, next);
    return said(terminal, next);
}

// value: the name a machine has now: the new one when it was renamed, its own otherwise.
async function current(uses: Uses, context: Context, named: string): Promise<string> {
    const renamed = named === '' ? '' : await uses.renamed(context, named);
    return renamed === undefined || renamed === '' ? named : renamed;
}

// value: the choice a terminal leaves for another, and whether it was lost: a file that is not one whole choice, which
// the new one replaces. Any other refusal of the file or its folder refuses the new choice too.
async function leaving(
    uses: Uses,
    context: Context,
    terminal: string,
): Promise<{ readonly kept: Choice | undefined; readonly lost: boolean }> {
    try {
        return { kept: await uses.read(context, terminal), lost: false };
    } catch (error) {
        if (!(held(error)?.unwrap() instanceof BrokenError)) {
            throw error;
        }
        return { kept: undefined, lost: true };
    }
}

// invariant: a machine the engine does not know is refused with the names it does, and nothing is kept; with no engine to
// answer, the machine is kept and said to be unchecked, since the terminal's choice is made with Spwn closed as open.
async function judged(run: Run, context: Context, machine: string): Promise<void> {
    if (machine === '') {
        return;
    }
    const found = await known(run, context, machine);
    if (found === undefined) {
        run.composed.header?.unchecked(machine);
        return;
    }
    if (!found.there) {
        throw noMachine.of(`${machine}; there is ${found.names.join(', ')}`);
    }
}

// value: the machine `use` keeps for the word typed, none for This Mac: `-` takes the one used before, and is refused
// when the terminal used no other.
function machineFor(typed: string, kept: Choice | undefined, terminal: string): string {
    if (typed !== back) {
        return typed === here ? '' : typed;
    }
    const before = kept?.before ?? '';
    if ((kept?.machine ?? '') === '' && before === '') {
        throw noneBefore.of(terminal);
    }
    return before === here ? '' : before;
}

// value: the choice kept for a machine, the one it leaves becoming the one used before, dated by the clock.
function choiceOf(machine: string, kept: Choice | undefined, at: Date): Choice {
    const left = kept?.machine ?? '';
    return {
        ...(machine === '' ? {} : { machine }),
        ...(left === '' ? {} : { before: left }),
        since: rfc3339(at),
    };
}

// value: what `use` answers, its keys in the order its declaration writes them, as the oracle's document wrote them
// and `--json` keeps them.
function inOrder(used: Used): Used {
    return {
        terminal: used.terminal,
        machine: used.machine,
        before: used.before,
        since: used.since,
    };
}

// invariant: `use` is answered here, with an engine or without: it is the state of the terminal that types it, read by
// its words, its argument and its help as every command is, and an engine is asked only which machines there are. Words that name no `use` are not asked here.
export async function use(
    run: Run,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<number | undefined> {
    const program = new Program({
        calls: [
            bind(useOf, async (asking, input) => inOrder(await chose(run, asking, input.machine))),
        ],
        name: run.composed.name ?? '',
    });
    const [named, found] = program.named(args);
    if (!found || named !== useOf.name) {
        return undefined;
    }
    try {
        await program.answer(context, args, (one) => {
            out.answer(one);
        });
    } catch (error) {
        return refuse(out, error);
    }
    return 0;
}

// invariant: a choice whose machine was renamed while the engine could not rewrite it follows the new name, and says
// it first; the choice is rewritten to it, and one that cannot be rewritten says it again at the next command.
export async function followed(run: Run, context: Context, choice: Choice): Promise<Choice> {
    const { header, uses } = run.composed;
    const terminal = (await run.composed.terminal?.()) ?? '';
    const machine = choice.machine ?? '';
    const now = await uses?.renamed(context, machine);
    if (now === undefined || now === '') {
        return choice;
    }
    header?.renamed(machine, now);
    const next = { ...choice, ...(choice.before === machine ? { before: now } : {}), machine: now };
    try {
        await uses?.write(context, terminal, next);
    } catch {
        return next;
    }
    return next;
}

// value: the words of what refused the desktop app's start: an error's message, or the words thrown.
function causeOf(refused: unknown): string {
    if (refused instanceof Error) {
        return refused.message;
    }
    return typeof refused === 'string' ? refused : '';
}

// value: what the command line says of an app that did not start, with what to do when what refused it says so.
function repaired(says: Message | undefined, refused: unknown): Message | undefined {
    return says === undefined || !(refused instanceof UnopenedError)
        ? says
        : { ...says, repair: refused.repair };
}

// invariant: `open` is read by the words, flags and help of every command, and asks no engine: it asks the desktop
// app to start, open or not, and the app starts the engine. It says so once the app was asked, and what refused it,
// screened, when it could not be started; a last start its engine refused is read before the app is asked, since the
// next start blanks it, and said after, so an engine that will refuse again is never only said to be opening; a program the folder names is said, and is not the one asked. Words that
// name no `open` are not asked here.
export async function opened(
    run: Run,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<number | undefined> {
    const { desktop, header, name = '', notOpened, opening, strayed } = run.composed;
    let refused: unknown;
    let before = '';
    const program = new Program({
        calls: [
            bind(openOf, async (asking, input) => {
                if ((await strayed?.(desktopKey)) === true) {
                    header?.strayed(desktopKey);
                }
                before = await refusedBefore(run, asking);
                try {
                    await desktop?.open(asking, input.background === 'true');
                } catch (error) {
                    refused = error;
                }
                return {};
            }),
        ],
        name,
    });
    const [named, found] = program.named(args);
    if (!found || named !== openOf.name) {
        return undefined;
    }
    const answered = await answeredHere(program, context, out, args);
    if (answered !== undefined) {
        return answered === 'helped' ? 0 : answered;
    }
    if (refused !== undefined) {
        return say(out, repaired(notOpened, refused), 'failed', causeOf(refused));
    }
    out.answer({ call: '', document: undefined, words: `${opening?.says ?? ''}\n${before}` });
    return opening?.exit ?? 0;
}
