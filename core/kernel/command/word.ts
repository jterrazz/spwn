import { worded as asksItsWord, field } from '../call/call.ts';
import type { Meta } from '../call/call.ts';
import { given, mismatch, named, typed as typedAs } from '../confirmation/confirmation.ts';
import type { Context } from '../confirmation/context.ts';
import { confirmedBy, namesLeftOut } from './usage.ts';

// value: the word a face gives a call: the yes, and the text typed after `--confirm` when it was typed.
export type Word = { readonly named: boolean; readonly typed: string; readonly yes: boolean };

// value: what a name typed is held against: the word the call declares, or else the name read from its input, and
// whether that name is the machine's, which an erasing switch, or a name the call may leave out and left out, asks.
function heldAgainst(
    meta: Meta,
    input: string,
    asks: boolean,
    erases: boolean,
): readonly [matched: string, machine: boolean] {
    const machine = erases || (namesLeftOut(meta) && field(input, meta.names) === '');
    return [asks ? meta.word : field(input, confirmedBy(meta, machine)), machine];
}

// invariant: the one place a name typed is matched, for the command line in this process and for every line the
// engine serves: no face's say-so that it matched one is taken. A call whose word is a name takes no yes: the name
// typed is held against the word the call declares, or else the name it destroys, read from its input as the call
// reads it, and the same name gives the word, another is refused before anything runs; a name typed for This Mac,
// which no face knows, is carried as typed, for the core that opens This Mac to hold it. A call whose word is asked
// only when an input holds it asks nothing otherwise. Any other call takes the yes, and a name typed with it is
// carried as typed. A call named by an argument it may leave out, left out, is held against the machine's name, as an
// erasing switch is (plan amendment 150 (b)).
export function worded(context: Context, meta: Meta, input: string, said: Word): Context {
    const erases = meta.erases !== '' && field(input, meta.erases) === 'true';
    const asks = asksItsWord(meta, input);
    if (meta.names === '' && !asks && !erases) {
        const yes = said.yes ? given(context) : context;
        return said.named ? typedAs(yes, said.typed) : yes;
    }
    const [matched, machine] = heldAgainst(meta, input, asks, erases);
    if (!said.named) {
        return context;
    }
    if (machine && matched === '') {
        return typedAs(context, said.typed);
    }
    if (said.typed !== matched) {
        throw mismatch.of(
            erases ? `${said.typed}, where the command acts on ${matched}` : said.typed,
        );
    }
    return named(context, said.typed);
}
