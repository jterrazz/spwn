/** A refusal as the engine tells it: its sentence, and what it is about when it says. */
export type Refusal = { readonly subject?: string; readonly when: string };

/** A refusal as the window says it: its sentence, and the field of a sheet it is about, by its input, when one. */
export type Said = { readonly field?: string; readonly why: string };

// value: a flag of the command line as the engine's sentence spells it, its name kept.
const FLAG = /(?<![\w-])--(?<name>[a-z][a-z-]*)/gu;

// value: the first flag a sentence spells, which names the field of a sheet the refusal is about.
const FIRST_FLAG = /(?<![\w-])--(?<name>[a-z][a-z-]*)/u;

// value: a word of the engine the window never defines, said as what it is: the book is the list of the devices this
// value: Mac trusts.
const BOOK = /\b(?<article>the|no) book\b/gu;

// value: a command between backticks, whole or with a name left to fill in; a word or a flag alone is none.
const COMMAND = /^[a-z][\w./-]* \S/u;

// invariant: the engine's sentence is said in the window's words: a flag as the value it holds, `--key` as "the key",
// invariant: the book as the list of trusted devices, no backtick around a word. A command is never rewritten, for it
// invariant: is typed as it stands.
export const inWords = (said: string): string =>
    said
        .split('`')
        .map((piece, at) =>
            at % 2 === 1 && COMMAND.test(piece)
                ? `\`${piece}\``
                : piece
                      .replaceAll(FLAG, 'the $<name>')
                      .replaceAll(BOOK, '$<article> list of trusted devices'),
        )
        .join('');

// invariant: a refusal is said in the window's words, then what it is about. The field it is about is the one its first
// invariant: flag names; no code of the engine is spelled here.
export function refusedOf(failure: Refusal): Said {
    const why = inWords(failure.when);
    const said = failure.subject === undefined ? why : `${why}: ${failure.subject}`;
    const field = FIRST_FLAG.exec(failure.when)?.groups?.name;
    return field === undefined ? { why: said } : { field, why: said };
}
