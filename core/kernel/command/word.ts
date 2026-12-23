import { worded as asksItsWord, field } from '../call/call.ts';
import type { Meta } from '../call/call.ts';
import { given, mismatch, named, typed as typedAs, typedOf } from '../confirmation/confirmation.ts';
import type { Context } from '../confirmation/context.ts';
import { shownAs } from '../confirmation/known.ts';
import type { Asked } from './asked.ts';
import { confirmedBy, namesLeftOut } from './usage.ts';

// value: the word a face gives a call: the yes, the text typed after `--confirm` when it was typed, and the mark of
// what the face showed when it opened its question, when it was served one.
export type Word = {
    readonly named: boolean;
    readonly seen?: string;
    readonly typed: string;
    readonly yes: boolean;
};

// value: the word a line of the wire carries.
export function wordOf(asked: Asked): Word {
    const { confirmed, seen = '', typed } = asked;
    return { named: typed !== '', seen, typed, yes: confirmed };
}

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

// value: the text a call waits for after `--confirm` with this input: its word, or the name it is held against; empty
// for the name of a machine the input does not say.
export function awaitedText(meta: Meta, input: string): string {
    const erases = meta.erases !== '' && field(input, meta.erases) === 'true';
    const [matched] = heldAgainst(meta, input, asksItsWord(meta, input), erases);
    return matched;
}

// invariant: a name typed for what a person knows by its name is carried as typed, for the call that knows that name
// to judge: until it does, one that is not the id gives no word. The name a person typed at a question asked since is
// the word, never the one the command was written with.
function carried(context: Context, said: Word, matched: string): Context {
    const typed = typedOf(context) || said.typed;
    const carrying = typedAs(shownAs(context, said.seen ?? ''), typed);
    return typed === matched && matched !== '' ? named(carrying, typed) : carrying;
}

// value: the word of a call that asks no name: the yes, with the mark of what it answers, and a name typed with it as it
// was typed.
function nameless(context: Context, said: Word): Context {
    const yes = shownAs(said.yes ? given(context) : context, said.seen ?? '');
    return said.named ? typedAs(yes, said.typed) : yes;
}

// value: whether the call itself judges the name typed: it knows its thing by a name, or no face knows the machine.
function judgedLater(meta: Meta, asks: boolean, matched: string, machine: boolean): boolean {
    return (!asks && confirmedBy(meta, machine) === meta.knows) || (machine && matched === '');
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
        return nameless(context, said);
    }
    const [matched, machine] = heldAgainst(meta, input, asks, erases);
    if (!said.named) {
        return shownAs(context, said.seen ?? '');
    }
    if (judgedLater(meta, asks, matched, machine)) {
        return carried(context, said, matched);
    }
    if (said.typed !== matched) {
        throw mismatch.of(
            erases ? `${said.typed}, where the command acts on ${matched}` : said.typed,
        );
    }
    return named(shownAs(context, said.seen ?? ''), said.typed);
}
