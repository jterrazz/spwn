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

import type { Output } from '../gateway/output.ts';
import { BrokenError, terminalName } from '../gateway/uses.ts';
import type { Uses } from '../gateway/uses.ts';
import type { Composed, Dated } from './composed.ts';
import { known } from './existing.ts';
import { refuse } from './refused.ts';
import { back, nameless } from './unnamed.ts';

type Choosing = Dated<'uses'> & Pick<Composed, 'engine' | 'header' | 'name' | 'terminal'>;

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
async function chose(ports: Choosing, context: Context, typed: string): Promise<Used> {
    const { now, uses } = ports;
    let terminal = '';
    try {
        terminal = (await ports.terminal?.()) ?? '';
    } catch (error) {
        await nameless(ports, context, typed, error);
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
    await judged(ports, context, machine);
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
async function judged(
    ports: Pick<Composed, 'engine' | 'header'>,
    context: Context,
    machine: string,
): Promise<void> {
    if (machine === '') {
        return;
    }
    const found = await known(ports, context, machine);
    if (found === undefined) {
        ports.header?.unchecked(machine);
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

// value: what `use` answers, its keys in the order its declaration writes them, which
// `--json` keeps.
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
    ports: Choosing,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<number | undefined> {
    const program = new Program({
        calls: [
            bind(useOf, async (asking, input) =>
                inOrder(await chose(ports, asking, input.machine)),
            ),
        ],
        name: ports.name ?? '',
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
export async function followed(
    ports: Pick<Composed, 'header' | 'terminal' | 'uses'>,
    context: Context,
    choice: Choice,
): Promise<Choice> {
    const { header, uses } = ports;
    const terminal = (await ports.terminal?.()) ?? '';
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
