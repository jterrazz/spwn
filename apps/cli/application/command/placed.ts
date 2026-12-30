import { isAbsolute, join, resolve } from 'node:path';

type Recipes = Pick<typeof import('@spwn/core'), 'imageFiles' | 'libraryName'>;

// value: the calls whose path may be a name of the Library instead, which is sent as it is typed.
const named = /^(?:library\.|machinefile\.|machines\.create$)/u;

// invariant: an image recipe keeps its project separate from the path the engine must check.
export function placing(
    folder: string,
    home: string | undefined,
    { imageFiles, libraryName }: Recipes,
): (word: string, call: string) => string {
    return (word, call) => {
        if (call === 'images.build') {
            return imageFiles(folder, word);
        }
        if (
            word === '' ||
            isAbsolute(word) ||
            word.includes(':') ||
            (named.test(call) && libraryName(word))
        ) {
            return word;
        }
        if (word === '~' || word.startsWith('~/')) {
            return home === undefined || home === '' ? word : join(home, word.slice(1));
        }
        return resolve(folder, word);
    };
}
