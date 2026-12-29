import { imageFiles } from '@spwn/core/machine/machinefile/contract/machinefile';
import { isAbsolute, join, resolve } from 'node:path';

// value: the calls whose path may be a name of the Library instead, which is sent as it is typed.
const named = /^(?:library\.|machinefile\.|machines\.create$)/u;

// invariant: an image recipe keeps its project separate from the path the engine must check.
export function placing(
    folder: string,
    home: string | undefined,
    library: (word: string) => boolean,
): (word: string, call: string) => string {
    return (word, call) => {
        if (call === 'images.build') {
            return imageFiles(folder, word);
        }
        if (
            word === '' ||
            isAbsolute(word) ||
            word.includes(':') ||
            (named.test(call) && library(word))
        ) {
            return word;
        }
        if (word === '~' || word.startsWith('~/')) {
            return home === undefined || home === '' ? word : join(home, word.slice(1));
        }
        return resolve(folder, word);
    };
}
