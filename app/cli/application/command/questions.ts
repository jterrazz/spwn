import {
    nameNeeded,
    needed,
    typed as typedAs,
    wordNeeded,
} from '@spwn/core/kernel/confirmation/confirmation';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { personAsked, shownAs } from '@spwn/core/kernel/confirmation/known';
import { from } from '@spwn/core/kernel/failure/mode';

import type { Output } from '../gateway/output.ts';
import { given } from './local.ts';
import type { Run } from './run.ts';

// value: a command as it is asked: its words, and the context that holds what the person typed.
export type Again = { readonly args: readonly string[]; readonly context: Context };

// value: a command as it was asked last, and what refused it, nothing when nothing did.
type Turn = readonly [last: Again, refusal: unknown];

// value: the input a question asks of a person, for a call refused in the way it answers, its input not given, and the
// name to type, empty for an input that is no name typed again.
function questioned(run: Run, args: readonly string[], refusal: unknown) {
    const { inputs, named, questions = [] } = run.composed;
    const [call, found] = named?.(args) ?? ['', false];
    const { code } = from(refusal).mode;
    const question = questions.find(
        (one) => found && one.call === call && one.refused.code === code,
    );
    const input = inputs?.(call).find((one) => one.name === question?.input);
    return input === undefined || given(args, input.name)
        ? undefined
        : { input, text: question?.names?.(from(refusal).subject) ?? '' };
}

// value: the question of a text a command waits for, shown as it is to be typed, in the words of the window.
function typing(text: string, name: string) {
    return {
        help: `Type ${text} to confirm, or nothing to leave it as it is.`,
        name,
        switch: false,
    };
}

// value: whether a call was refused for its name or its word alone, which a person can type.
function wantsTyped(refusal: unknown): boolean {
    const { code } = from(refusal).mode;
    return code === nameNeeded.code || code === wordNeeded.code;
}

// value: the question of a call that waits for a yes, after what the call does.
const yes = {
    help: 'Continue? Type yes, or nothing to leave it as it is.',
    name: 'answer',
};

// value: the command asked again with the yes a person typed, as the option a script gives, before a lone `--`, and with
// the mark of what they read, so another thing by then is asked again; none for any other answer.
async function agreed(run: Run, last: Again, refusal: unknown): Promise<Again | undefined> {
    const { args, context } = last;
    const { seen, subject } = from(refusal);
    const typed = given(args, 'yes') ? '' : await typedAt(run, last, yes, subject);
    if (typed.toLowerCase() !== 'yes') {
        return undefined;
    }
    const end = args.indexOf('--');
    const at = end === -1 ? args.length : end;
    return { args: args.toSpliced(at, 0, '--yes'), context: shownAs(context, seen) };
}

// value: what a person is shown to type: the input a question asks, by its own help, or the text a command waits for.
async function shownFor(
    run: Run,
    { args }: Again,
    refusal: unknown,
    question: ReturnType<typeof questioned>,
) {
    if (question !== undefined) {
        return question.text === '' ? question.input : typing(question.text, 'name');
    }
    const text = (await run.composed.awaiting?.(args)) ?? '';
    const isWord = from(refusal).mode.code === wordNeeded.code;
    return typing(text === '' ? 'its name' : text, isWord ? 'word' : 'name');
}

// value: the line a person types, after what the question is about; empty when it cannot be read.
async function typedAt(
    run: Run,
    { context }: Again,
    input: { readonly help: string; readonly name: string },
    about: string,
): Promise<string> {
    try {
        return (await run.composed.seat?.ask(context, input, about)) ?? '';
    } catch {
        return '';
    }
}

// value: the command asked again with what the person typed, none when there is no question or no answer. `named` says
// it waits for a name or a word: the one line typed is then that too.
async function asked(run: Run, [last, refusal]: Turn, named: boolean): Promise<Again | undefined> {
    const { args, context } = last;
    const { seen, subject } = from(refusal);
    const byName = seen !== '' || wantsTyped(refusal);
    const question = byName ? undefined : questioned(run, args, refusal);
    if (!byName && question === undefined) {
        return undefined;
    }
    if (question?.input.switch === true) {
        return { args: [...args, `--${question.input.name}`], context };
    }
    const typed = await typedAt(run, last, await shownFor(run, last, refusal, question), subject);
    if (typed === '') {
        return undefined;
    }
    const naming = byName || named ? typedAs(context, typed) : context;
    return question === undefined
        ? { args, context: shownAs(naming, seen) }
        : { args: [...args, `--${question.input.name}`, typed], context: naming };
}

// invariant: a call refused in a way a question answers, its input not given, asks the person at this terminal that
// input, once, after what the refusal is about, by the help its call declares, and the call is asked again with it, as
// `init` on a Mac with no name asks its name. This is the one place of the program a question is asked from, and only for
// words a person reads: with `--json`, which a program reads though it sits at a terminal, for a `--plan`, with no
// person here, nothing typed, or any other refusal, the refusal stands, and it names the option. A refusal that carries
// a mark is a question about the very thing it names: the name typed goes back with that mark, as no option of the
// command, so a script has no words for it. A switch is asked nothing: that a person is here to be asked is its answer,
// as a sign-in held at a terminal needs. A call that only waits for its name or its word is first asked again as one a person is
// about to answer, with none given, so it runs nothing: what it would refuse whatever is typed is said with no question,
// and what it doubts is the question itself, so one name answers both. The name is judged where `--confirm` is.
// A call that waits for a yes asks it in place, and the whole word alone is one.
export async function answeredFor(
    run: Run,
    out: Output,
    [last, refusal]: Turn,
    ask: (one: Again) => Promise<unknown>,
): Promise<Turn> {
    const { drawn, seat } = run.composed;
    if (
        refusal === undefined ||
        out !== drawn ||
        given(last.args, 'plan') ||
        seat?.here() !== true
    ) {
        return [last, refusal];
    }
    const named = wantsTyped(refusal) && from(refusal).seen === '';
    const said = named
        ? ((await ask({ ...last, context: personAsked(last.context) })) ?? refusal)
        : refusal;
    const again = await (from(said).mode.code === needed.code
        ? agreed(run, last, said)
        : asked(run, [last, said], named));
    return again === undefined ? [last, said] : [again, await ask(again)];
}
