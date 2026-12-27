// value: a word as a shell reads it back whole: as it is when it holds nothing a shell splits or reads, quoted
// otherwise. Every command Spwn tells a person to run writes the names it takes so, since `This Mac` is two words.
export function pasted(word: string): string {
    return /^[\w@./:+-]+$/u.test(word) ? word : `'${word.replaceAll("'", String.raw`'\''`)}'`;
}
