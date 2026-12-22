import { completionOf, noShell } from '@spwn/core/engine/engine/contract/completion';
import { editOf, homeless } from '@spwn/core/engine/engine/contract/preferences';
import { bind } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import { closed } from '../gateway/engine.ts';
import type { Output } from '../gateway/output.ts';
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

// invariant: the editor that opens is said before it does while the person named none, with the file to name one in.
async function opens(run: Run, context: Context): Promise<string> {
    const { editor, header, unset } = run.composed;
    const opening = (await editor?.(context)) ?? '';
    const file = (await unset?.(context)) ?? '';
    if (file !== '') {
        header?.editing(opening, file);
    }
    return opening;
}

// invariant: `completion` and `preferences edit` are read by the words, flags and help of every command and ask no
// engine, so both work with Spwn closed. `completion` prints its script on the standard output and writes no file; a
// shell with no script is refused. `preferences edit` opens the owner's file in his editor, only with a person at this
// terminal, and is refused otherwise before anything runs; Spwn makes the folder of the file, closed to others, when it
// is missing, so the editor can save, and never the file, and an editor that ended in a failure has said why itself. An
// editor the person never chose is named before it opens, with the file that names another.
// Words that name neither are not asked here.
export async function local(
    run: Run,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<number | undefined> {
    const { name = '', needsTerminal, preferences = '', prepare, seat, shells } = run.composed;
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
                const exit = (await seat?.edit(asking, await opens(run, asking), preferences)) ?? 0;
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

// invariant: a call refused in a way a question answers, its input not given, asks the person at this terminal that
// input, once, after what the refusal is about, by the help its call declares, and the call is asked again with it, as
// `init` on a Mac with no name asks its name. With no person here, nothing typed, or any other refusal, the refusal
// stands, and it names the option.
export async function asked(
    run: Run,
    context: Context,
    refusal: unknown,
    args: readonly string[],
): Promise<readonly string[] | undefined> {
    const { inputs, named, questions = [], seat } = run.composed;
    if (named === undefined || seat === undefined || inputs === undefined) {
        return undefined;
    }
    const [call, found] = named(args);
    if (!found) {
        return undefined;
    }
    const { code } = from(refusal).mode;
    const question = questions.find((one) => one.call === call && one.refused.code === code);
    if (question === undefined || given(args, question.input) || !seat.here()) {
        return undefined;
    }
    const input = inputs(call).find((one) => one.name === question.input);
    if (input === undefined) {
        return undefined;
    }
    let typed = '';
    try {
        typed = await seat.ask(context, input, from(refusal).subject);
    } catch {
        return undefined;
    }
    return typed === '' ? undefined : [...args, `--${input.name}`, typed];
}
