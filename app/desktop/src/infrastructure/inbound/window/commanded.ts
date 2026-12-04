/** A command typed in the window, read as its words; or why it cannot be. */
export type Commanded =
    | { readonly state: 'refused'; readonly why: string }
    | { readonly state: 'words'; readonly words: readonly string[] };

// value: where the cutting is: the words cut so far, the word being read, none between two, the quote it is inside,
// value: and whether the letter before was a backslash outside quotes.
type Cutting = {
    escaped: boolean;
    quote: string | undefined;
    word: string | undefined;
    readonly words: string[];
};

const QUOTES = new Set(["'", '"']);

function outside(cutting: Cutting, letter: string): void {
    if (QUOTES.has(letter)) {
        cutting.quote = letter;
        cutting.word ??= '';
    } else if (letter === '\\') {
        cutting.escaped = true;
    } else if (/\s/u.test(letter)) {
        if (cutting.word !== undefined) {
            cutting.words.push(cutting.word);
        }
        cutting.word = undefined;
    } else {
        cutting.word = (cutting.word ?? '') + letter;
    }
}

function read(cutting: Cutting, letter: string): void {
    if (cutting.escaped) {
        cutting.word = (cutting.word ?? '') + letter;
        cutting.escaped = false;
    } else if (cutting.quote === undefined) {
        outside(cutting, letter);
    } else if (letter === cutting.quote) {
        cutting.quote = undefined;
    } else {
        cutting.word = (cutting.word ?? '') + letter;
    }
}

// invariant: a command typed is cut into its words as a terminal cuts them, and nothing more: a space ends a word, a
// invariant: quote, single or double, keeps what it holds whole in one word, and a backslash outside quotes keeps the
// invariant: letter after it as it is. Nothing is expanded, so `$HOME`, `*` and `;` are letters of a word: the words
// invariant: reach the machine's own shell each quoted whole, and no shell of this Mac reads them (plan amendment 140
// invariant: (c)). A quote left open is refused, and so is a command of no word.
export function commanded(typed: string): Commanded {
    const cutting: Cutting = { escaped: false, quote: undefined, word: undefined, words: [] };
    for (const letter of typed) {
        read(cutting, letter);
    }
    if (cutting.quote !== undefined || cutting.escaped) {
        return { state: 'refused', why: 'A quote is left open: close it, then run the command.' };
    }
    const words = cutting.word === undefined ? cutting.words : [...cutting.words, cutting.word];
    return words.length === 0
        ? { state: 'refused', why: 'Type a command to run.' }
        : { state: 'words', words };
}
