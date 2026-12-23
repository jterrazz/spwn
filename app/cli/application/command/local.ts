import { completionOf, noShell } from '@spwn/core/engine/engine/contract/completion';
import { editOf, editorKey, homeless } from '@spwn/core/engine/engine/contract/preferences';
import { bind } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import { typed as typedAs } from '@spwn/core/kernel/confirmation/confirmation';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { shownAs } from '@spwn/core/kernel/confirmation/known';
import { from } from '@spwn/core/kernel/failure/mode';
import { kept } from '@spwn/core/kernel/secret/screen';

import { closed } from '../gateway/engine.ts';
import type { Output } from '../gateway/output.ts';
import type { Editor } from '../gateway/terminal.ts';
import { interrupted, refuse, say } from './refused.ts';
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
// said as the machinery says it; what refused it is told, unless it was interrupted, and nothing else is printed by the
// program.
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
        return context.signal.aborted ? interrupted : refuse(out, error);
    }
    return helped ? 'helped' : undefined;
}

// invariant: an editor found, gone or never chosen is said before one opens, and so is one the folder names, unused.
async function opens(run: Run, context: Context): Promise<Editor> {
    const { editor, header, strayed } = run.composed;
    if ((await strayed?.(editorKey)) === true) {
        header?.strayed(editorKey);
    }
    const opening = (await editor?.(context)) ?? { editor: '' };
    header?.editing(opening);
    return opening.editor;
}

// invariant: what the editor saved is the owner's and is kept, however the editor ended; a file it changed and then
// failed, or left with nothing in it, is said, so no preference is lost in silence.
async function edits(run: Run, context: Context, file: string): Promise<number> {
    const { header, prepare, saved, seat } = run.composed;
    await prepare?.(context);
    const editor = await opens(run, context);
    const before = await saved?.();
    let exit = 1;
    try {
        exit = (await seat?.edit(context, editor, file)) ?? 0;
    } finally {
        const after = await saved?.();
        if (after !== undefined && after !== before) {
            header?.saved(file, { emptied: after.trim() === '', failed: exit !== 0 });
        }
    }
    return exit;
}

// invariant: `completion` and `preferences edit` are read by the words, flags and help of every command and ask no
// engine, so both work with Spwn closed. `completion` prints its script on the standard output and writes no file; a
// shell with no script is refused. `preferences edit` opens the owner's file in his editor, only with a person at this
// terminal, and is refused otherwise before anything runs; Spwn makes the folder of the file, closed to others, when it
// is missing, so the editor can save, and never the file, and an editor that ended in a failure has said why itself. An
// editor the person never chose, one just found by its name, or one that is no longer there is said before one opens.
// Words that name neither are not asked here.
export async function local(
    run: Run,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<number | undefined> {
    const { name = '', needsTerminal, preferences = '', seat, shells } = run.composed;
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
                edited = (await edits(run, asking, preferences)) === 0 ? 0 : 1;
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

// value: the input a question asks of a person, for a call refused in the way it answers, its input not given.
function questioned(run: Run, args: readonly string[], refusal: unknown) {
    const { inputs, named, questions = [] } = run.composed;
    const [call, found] = named?.(args) ?? ['', false];
    const { code } = from(refusal).mode;
    const question = questions.find(
        (one) => found && one.call === call && one.refused.code === code,
    );
    return question === undefined || given(args, question.input)
        ? undefined
        : inputs?.(call).find((one) => one.name === question.input);
}

// value: a command asked again: its words, and the context that holds what the person typed.
type Again = { readonly args: readonly string[]; readonly context: Context };

const itsName = {
    help: 'Type its name to go on, or nothing to leave it as it is.',
    name: 'name',
    switch: false,
};

// invariant: a call refused in a way a question answers, its input not given, asks the person at this terminal that
// input, once, after what the refusal is about, by the help its call declares, and the call is asked again with it, as
// `init` on a Mac with no name asks its name. This is the one place of the program a question is asked from, and only for
// words a person reads: with `--json`, which a program reads though it sits at a terminal, for a `--plan`, with no
// person here, nothing typed, or any other refusal, the refusal stands, and it names the option. A refusal that carries
// a mark is a question about the very thing it names: the name typed goes back with that mark, as no option of the
// command, so a script has no words for it. A switch is asked nothing: that a person is here to be asked is its answer,
// as a sign-in held at a terminal needs.
export async function asked(
    run: Run,
    context: Context,
    out: Output,
    { args, refusal }: { readonly args: readonly string[]; readonly refusal: unknown },
): Promise<Again | undefined> {
    const { seat } = run.composed;
    if (out !== run.composed.drawn || given(args, 'plan') || seat?.here() !== true) {
        return undefined;
    }
    const { seen, subject } = from(refusal);
    const input = seen === '' ? questioned(run, args, refusal) : itsName;
    if (input === undefined) {
        return undefined;
    }
    if (input.switch) {
        return { args: [...args, `--${input.name}`], context };
    }
    let typed = '';
    try {
        typed = await seat.ask(context, input, subject);
    } catch {
        return undefined;
    }
    if (typed === '') {
        return undefined;
    }
    return seen === ''
        ? { args: [...args, `--${input.name}`, typed], context }
        : { args, context: shownAs(typedAs(context, typed), seen) };
}
