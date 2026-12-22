import { completionOf, noShell } from '@spwn/core/engine/engine/contract/completion';
import { editOf, homeless } from '@spwn/core/engine/engine/contract/preferences';
import { bind } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import { typed as typedAs } from '@spwn/core/kernel/confirmation/confirmation';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { shownAs } from '@spwn/core/kernel/confirmation/known';
import type { FailureError } from '@spwn/core/kernel/failure/failure';
import { from } from '@spwn/core/kernel/failure/mode';
import { kept } from '@spwn/core/kernel/secret/screen';

import { closed } from '../gateway/engine.ts';
import type { Output } from '../gateway/output.ts';
import type { Seat } from '../gateway/terminal.ts';
import { refuse, say } from './refused.ts';
import type { Run } from './run.ts';

// value: whether a word asks for the help of the command, which needs no person.
export function asksHelp(words: readonly string[]): boolean {
    const end = words.indexOf('--');
    return (end === -1 ? words : words.slice(0, end)).some(
        (word) => word === '--help' || word === '-h',
    );
}

// value: whether the words give an option, as two words or as one.
function given(args: readonly string[], option: string): boolean {
    return args.some((word) => word === `--${option}` || word.startsWith(`--${option}=`));
}

// invariant: a command the command line answers by itself is asked of a program of its own calls alone, and a help is
// said as the machinery says it; what refused it is told, and nothing else is printed by the program.
export async function answeredHere(
    program: Program,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<'helped' | number | undefined> {
    let helped = false;
    try {
        await program.answer(context, args, (one) => {
            if (one.call === '') {
                helped = true;
                out.answer(one);
            }
        });
    } catch (error) {
        if (error === closed) {
            throw error;
        }
        return refuse(out, error);
    }
    return helped ? 'helped' : undefined;
}

// invariant: `completion` and `preferences edit` are read by the words, flags and help of every command and ask no
// engine, so both work with Spwn closed. `completion` prints its script on the standard output and writes no file; a
// shell with no script is refused. `preferences edit` opens the owner's file in his editor, only with a person at this
// terminal, and is refused otherwise before anything runs; Spwn makes the folder of the file, closed to others, when it
// is missing, so the editor can save, and never the file, and an editor that ended in a failure has said why itself.
// Words that name neither are not asked here.
export async function local(
    run: Run,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<number | undefined> {
    const {
        editor = '',
        name = '',
        needsTerminal,
        preferences = '',
        prepare,
        seat,
        shells,
    } = run.composed;
    let script = '';
    let edited = 0;
    const program = new Program({
        calls: [
            bind(completionOf, async (_context, input) => {
                const written = shells?.script(input.shell);
                if (written === undefined) {
                    throw noShell.of(input.shell);
                }
                script = written;
                return await Promise.resolve({});
            }),
            bind(editOf, async (asking) => {
                if (preferences === '') {
                    throw homeless.of('');
                }
                await prepare?.(asking);
                const exit = (await seat?.edit(asking, editor, preferences)) ?? 0;
                edited = exit === 0 ? 0 : 1;
                return {};
            }),
        ],
        name,
    });
    const [named, found] = program.named(args);
    if (!found) {
        return undefined;
    }
    if (named === editOf.name && !asksHelp(args) && seat?.here() !== true) {
        return say(out, needsTerminal, 'refused');
    }
    const answered = await answeredHere(program, context, out, args);
    if (answered !== undefined) {
        return answered === 'helped' ? 0 : answered;
    }
    if (script !== '') {
        out.answer({ call: '', document: undefined, words: script });
    }
    return edited;
}

// value: a command asked again: its words, and the context that holds what the person typed.
type Again = { readonly args: readonly string[]; readonly context: Context };

const itsName = { help: 'Type its name to go on, or nothing to leave it as it is.', name: 'name' };

// value: what the person typed; nothing when their input ended.
async function answer(
    seat: Seat,
    input: Parameters<Seat['ask']>[0],
    about: string,
): Promise<string> {
    try {
        return await seat.ask(input, about);
    } catch {
        return '';
    }
}

// invariant: a refusal that carries a mark is a question about the very thing it names: the name typed here goes back
// with that mark, as no option of the command, so a script has no words for it.
async function answeredByName(
    run: Run,
    context: Context,
    refusal: FailureError,
    args: readonly string[],
): Promise<Again | undefined> {
    const { seat } = run.composed;
    if (seat?.here() !== true) {
        return undefined;
    }
    const typed = await answer(seat, itsName, refusal.subject);
    return typed === ''
        ? undefined
        : { args, context: shownAs(typedAs(context, typed), refusal.seen) };
}

// invariant: a read that ended because work it needs goes on is asked again by itself while a person waits at this
// terminal, who reads how far it is on one line; with nobody here it is refused as it was. Each ask waits on its own,
// so nothing is counted here, and a command interrupted asks no more.
export async function waited(
    run: Run,
    context: Context,
    error: unknown,
    ask: () => Promise<unknown>,
): Promise<unknown> {
    const { seat, waiting } = run.composed;
    if (waiting === undefined || seat?.here() !== true) {
        return error;
    }
    const comes = (one: unknown): boolean =>
        one !== undefined && from(one).mode.code === waiting.on.code;
    let refused = error;
    while (comes(refused) && !context.signal.aborted) {
        waiting.says(`${waiting.on.when}: ${kept(from(refused).subject)}`);
        refused = await ask();
    }
    if (comes(error)) {
        waiting.says('');
    }
    return refused;
}

// invariant: a call refused in a way a question answers, its input not given, asks the person at this terminal that
// input, once, after what the refusal is about, by the help its call declares, and the call is asked again with it, as
// `init` on a Mac with no name asks its name. With no person here, nothing typed, or any other refusal, the refusal
// stands, and it names the option.
async function filled(
    run: Run,
    refusal: FailureError,
    args: readonly string[],
): Promise<readonly string[] | undefined> {
    const { inputs, named: calling, questions = [], seat } = run.composed;
    if (calling === undefined || seat === undefined || inputs === undefined) {
        return undefined;
    }
    const [call, found] = calling(args);
    const question = questions.find(
        (one) => found && one.call === call && one.refused.code === refusal.mode.code,
    );
    if (question === undefined || given(args, question.input) || !seat.here()) {
        return undefined;
    }
    const input = inputs(call).find((one) => one.name === question.input);
    const typed = input === undefined ? '' : await answer(seat, input, refusal.subject);
    return typed === '' ? undefined : [...args, `--${question.input}`, typed];
}

// value: the command as the person at this terminal answered the question its refusal asks; nothing when it asks none,
// or nobody answered.
export async function asked(
    run: Run,
    context: Context,
    error: unknown,
    args: readonly string[],
): Promise<Again | undefined> {
    const refusal = from(error);
    if (refusal.seen !== '') {
        return await answeredByName(run, context, refusal, args);
    }
    const again = await filled(run, refusal, args);
    return again === undefined ? undefined : { args: again, context };
}
