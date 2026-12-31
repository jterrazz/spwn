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
import type { Asked } from '../gateway/terminal.ts';
import type { Composed } from './composed.ts';
import { given, withOption } from './options.ts';

type Questions = Pick<Composed, 'awaiting' | 'drawn' | 'inputs' | 'named' | 'questions' | 'seat'>;

// value: a command as it is asked: its words, and the context that holds what the person typed.
export type Again = { readonly args: readonly string[]; readonly context: Context };

// value: a command as it was asked last, and what refused it, nothing when nothing did.
type Turn = readonly [last: Again, refusal: unknown];

// value: the input a question asks of a person, for a call refused in the way it answers, its input not given.
function questioned(ports: Questions, args: readonly string[], refusal: unknown) {
    const { inputs, named, questions = [] } = ports;
    const [call, found] = named?.(args) ?? ['', false];
    const { code } = from(refusal).mode;
    const question = questions.find(
        (one) => found && one.call === call && one.refused.code === code,
    );
    const input = inputs?.(call).find((one) => one.name === question?.input);
    return input === undefined || given(args, input.name) ? undefined : input;
}

// value: the question of a text a command waits for, shown as it is to be typed, in the words of the window.
function typing(text: string, name: string) {
    return {
        confirms: true,
        help: `Type ${text} to confirm, or nothing to leave it as it is.`,
        name,
        switch: false,
    } as const;
}

// value: the start of the mark of a doubt, whose question opens with the name it is answered by.
const doubt = 'doubt:';

// value: whether a call was refused for its name or its word alone, which a person can type.
function wantsTyped(refusal: unknown): boolean {
    const { code } = from(refusal).mode;
    return code === nameNeeded.code || code === wordNeeded.code;
}

// value: the question of a call that waits for a yes, after what the call does.
const yes = {
    confirms: true,
    help: 'Continue? Type yes, or nothing to leave it as it is.',
    name: 'answer',
} as const;

// value: the command asked again with the yes a person typed, as the option a script gives, before a lone `--`, and with
// the mark of what they read, so another thing by then is asked again; none for any other answer.
async function agreed(ports: Questions, last: Again, refusal: unknown): Promise<Again | undefined> {
    const { args, context } = last;
    const { seen, subject } = from(refusal);
    const typed = given(args, 'yes') ? '' : await typedAt(ports, last, yes, subject);
    if (typed.toLowerCase() !== 'yes') {
        return undefined;
    }
    return { args: withOption(args, '--yes'), context: shownAs(context, seen) };
}

// value: what a person is shown to type: the input a question asks, by its own help, or the text a command waits for. One
// that waits for none and doubts a guest is answered by the name its refusal opens with.
async function shownFor(
    ports: Questions,
    { args }: Again,
    refusal: unknown,
    question: ReturnType<typeof questioned>,
) {
    if (question !== undefined) {
        return question;
    }
    const { mode, seen, subject } = from(refusal);
    const doubted = seen.startsWith(doubt) ? (subject.split(': ', 1)[0] ?? '') : 'its name';
    const awaited = (await ports.awaiting?.(args)) ?? '';
    return typing(awaited || doubted, mode.code === wordNeeded.code ? 'word' : 'name');
}

// value: the line a person types, after what the question is about; empty when they could not be asked, and told why.
async function typedAt(
    ports: Questions,
    { context }: Again,
    input: Asked,
    about: string,
): Promise<string> {
    try {
        return (await ports.seat?.ask(context, input, about)) ?? '';
    } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        ports.seat?.tell(`Nothing was asked: ${why}. Run the command again.`);
        return '';
    }
}

// value: the command asked again with what the person typed, none when there is no question or no answer.
async function asked(ports: Questions, [last, refusal]: Turn): Promise<Again | undefined> {
    const { args, context } = last;
    const { seen, subject } = from(refusal);
    const byName = seen !== '' || wantsTyped(refusal);
    const question = byName ? undefined : questioned(ports, args, refusal);
    if (!byName && question === undefined) {
        return undefined;
    }
    if (question?.switch === true) {
        return { args: withOption(args, `--${question.name}`), context };
    }
    const typed = await typedAt(
        ports,
        last,
        await shownFor(ports, last, refusal, question),
        subject,
    );
    if (typed === '') {
        return undefined;
    }
    return question === undefined
        ? { args, context: shownAs(typedAs(context, typed), seen) }
        : { args: withOption(args, `--${question.name}`, typed), context };
}

// invariant: a call refused in a way a question answers, its input not given, asks the person at this terminal that
// input, once, after what the refusal is about, by the help its call declares, and the call is asked again with it, as
// `init` on a Mac with no name asks its name. This is the one place of the program a question is asked from, and only for
// words a person reads: with `--json`, which a program reads though it sits at a terminal, for a `--plan`, with no
// person here, nothing typed, or any other refusal, the refusal stands, and it names the option. A refusal that carries
// a mark is a question about the very thing it names: the name typed goes back with that mark, as no option of the
// command, so a script has no words for it. A switch is asked nothing: that a person is here to be asked is its answer,
// as a sign-in held at a terminal needs. A call that only waits for its name, its word or a yes is first asked again as one a person
// is about to answer, with none given, so it runs nothing: what it would refuse whatever is typed is said with no
// question, what it doubts is the question itself, so one name answers both, and what it is about comes with its mark. The name is judged where `--confirm` is.
// A call that waits for a yes asks it in place, and the whole word alone is one.
export async function answeredFor(
    ports: Questions,
    out: Output,
    [last, refusal]: Turn,
    ask: (one: Again) => Promise<unknown>,
): Promise<Turn> {
    const { drawn, seat } = ports;
    if (
        refusal === undefined ||
        out !== drawn ||
        given(last.args, 'plan') ||
        seat?.here() !== true
    ) {
        return [last, refusal];
    }
    const { mode, seen } = from(refusal);
    const waits = wantsTyped(refusal) || mode.code === needed.code;
    const said =
        waits && !seen.startsWith(doubt)
            ? ((await ask({ ...last, context: personAsked(last.context) })) ?? refusal)
            : refusal;
    const again = await (from(said).mode.code === needed.code
        ? agreed(ports, last, said)
        : asked(ports, [last, said]));
    return again === undefined ? [last, said] : [again, await ask(again)];
}
