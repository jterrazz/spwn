// value: what a call that changes something would do, said before anything changes: its steps in their order, and
// the files it would write; the mark of what it was read from, which goes back with the word, so the call runs for that
// alone; and, for an act given back the digest of what was read (`--seen`), that digest, which no sentence has to be read
// for.
export type Plan = {
    readonly digest?: string;
    readonly seen?: string;
    readonly steps: readonly string[];
    readonly writes: readonly string[];
};

// value: what a call sees as it asks for its word: the words that say it, and its mark, for the word to answer.
export type Marked = { readonly now: string; readonly seen: string };
