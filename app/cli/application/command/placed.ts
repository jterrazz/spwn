import { isAbsolute, join, resolve } from 'node:path';

// invariant: only Machinefile calls accept Library names in place of local paths.
export function placing(
    folder: string,
    home: string | undefined,
    library: (word: string) => boolean,
): (word: string, call: string) => string {
    return (word, call) => {
        if (
            word === '' ||
            isAbsolute(word) ||
            word.includes(':') ||
            (call.startsWith('machinefile.') && library(word))
        ) {
            return word;
        }
        if (word === '~' || word.startsWith('~/')) {
            return home === undefined || home === '' ? word : join(home, word.slice(1));
        }
        return resolve(folder, word);
    };
}
