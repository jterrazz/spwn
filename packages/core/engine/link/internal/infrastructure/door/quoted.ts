// value: the words of a command as one line a POSIX shell reads back into the same words: each word in single
// quotes, a quote inside it closed, escaped and opened again.
export function quoted(words: readonly string[]): string {
    if (words.length === 0) {
        throw new Error('an empty command runs nothing');
    }
    return words
        .map((word, index) => {
            if (word.includes('\0')) {
                throw new Error(
                    `the word ${String(index)} of the command holds a NUL, which no shell carries`,
                );
            }
            return `'${word.replaceAll("'", String.raw`'\''`)}'`;
        })
        .join(' ');
}
