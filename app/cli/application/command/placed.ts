import { isAbsolute, join, resolve } from 'node:path';

// invariant: a path typed for an input declared `path` is sent absolute, so the engine, which runs in no folder of
// the owner's, reads the file he named where he stands (E2E-FIX-A #1): a relative path from the folder the command is
// typed in, `~` and `~/…` from his home. A word that is already absolute, names a file of the Library (`library`:
// `@<source>/…` or a bare name), or names a place of a machine or of the shelf (`<machine>:<path>`, `shelf:<note>`) is sent as
// typed, and so is every word with no home to read `~` from.
export function placing(
    folder: string,
    home: string | undefined,
    library: (word: string) => boolean,
): (word: string) => string {
    return (word) => {
        if (word === '' || isAbsolute(word) || word.includes(':') || library(word)) {
            return word;
        }
        if (word === '~' || word.startsWith('~/')) {
            return home === undefined || home === '' ? word : join(home, word.slice(1));
        }
        return resolve(folder, word);
    };
}
