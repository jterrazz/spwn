import { given, typed as typedAs } from '../confirmation/confirmation.ts';
import type { Context } from '../confirmation/context.ts';
import { shownAs } from '../confirmation/shown.ts';

// value: the word a face gives a call: the yes, the text typed after `--confirm` when it was typed, and the mark of
// what the face showed when it opened its question, when it was served one.
export type Word = {
    readonly named: boolean;
    readonly seen?: string;
    readonly typed: string;
    readonly yes: boolean;
};

// value: the word of a call that asks no name: the yes, or a name typed at a question that carried a mark, which the
// call holds against what it asked about; the mark goes with either.
export function nameless(context: Context, said: Word): Context {
    const { named: isTyped, seen = '', typed, yes } = said;
    const shown = shownAs(yes || (isTyped && seen !== '') ? given(context) : context, seen);
    return isTyped ? typedAs(shown, typed) : shown;
}
