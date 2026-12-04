/** A command typed in the window, read as its words; or why it cannot be. */
export type Commanded =
    | { readonly state: 'refused'; readonly why: string }
    | { readonly state: 'words'; readonly words: readonly string[] };

// invariant: a command typed is cut into its words as a terminal cuts them, and nothing more: a space ends a word, a
// invariant: quote, single or double, keeps what it holds whole in one word, and a backslash outside quotes keeps the
// invariant: letter after it as it is. Nothing is expanded, so `$HOME`, `*` and `;` are letters of a word: the words
// invariant: reach the machine's own shell each quoted whole, and no shell of this Mac reads them (plan amendment 140
// invariant: (c)). A quote left open is refused, and so is a command of no word.
export function commanded(typed: string): Commanded {
    const words: string[] = [];
    let word: string | undefined;
    let quote: '"' | "'" | undefined;
    let escaped = false;
    for (const letter of typed) {
        if (escaped) {
            word = (word ?? '') + letter;
            escaped = false;
        } else if (quote !== undefined) {
            if (letter === quote) {
                quote = undefined;
            } else {
                word = (word ?? '') + letter;
            }
        } else if (letter === '"' || letter === "'") {
            quote = letter;
            word ??= '';
        } else if (letter === '\\') {
            escaped = true;
        } else if (/\s/u.test(letter)) {
            if (word !== undefined) {
                words.push(word);
                word = undefined;
            }
        } else {
            word = (word ?? '') + letter;
        }
    }
    if (quote !== undefined || escaped) {
        return { state: 'refused', why: 'A quote is left open: close it, then run the command.' };
    }
    if (word !== undefined) {
        words.push(word);
    }
    return words.length === 0
        ? { state: 'refused', why: 'Type a command to run.' }
        : { state: 'words', words };
}
