/** A refusal as the engine tells it: its sentence, and what it is about when it says. */
export type Refusal = { readonly subject?: string; readonly when: string };

/** A refusal as the window says it: its sentence, and the field of a sheet it is about, by its input, when one. */
export type Said = { readonly field?: string; readonly why: string };

// value: a flag of the command line as the engine's sentence spells it, its name kept.
const FLAG = /(?<![\w-])--(?<name>[a-z][a-z-]*)/gu;

// value: the first flag a sentence spells, which names the field of a sheet the refusal is about (N6).
const FIRST_FLAG = /(?<![\w-])--(?<name>[a-z][a-z-]*)/u;

// value: a word of the engine the window never defines, said as what it is: the book is the list of the devices this
// value: Mac trusts (plan amendment 135, N5).
const BOOK = /\b(?<article>the|no) book\b/gu;

// invariant: a refusal is said in the window's words: a flag as the value it holds, `--key` as "the key", no backtick
// invariant: drawn raw, the book as the list of trusted devices, then what it is about (plan amendment 128 (a)). The
// invariant: field it is about is the one its first flag names; no code of the engine is spelled here.
export function refusedOf(failure: Refusal): Said {
    const why = failure.when
        .replaceAll(FLAG, 'the $<name>')
        .replaceAll('`', '')
        .replaceAll(BOOK, '$<article> list of trusted devices');
    const said = failure.subject === undefined ? why : `${why}: ${failure.subject}`;
    const field = FIRST_FLAG.exec(failure.when)?.groups?.name;
    return field === undefined ? { why: said } : { field, why: said };
}
