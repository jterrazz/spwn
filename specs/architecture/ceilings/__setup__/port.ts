import type { Files } from '../../../__setup__/files.ts';

// value: the files of the port, deleted with the Go: the oracle's tests with no twin yet, the calls the differential
// compares, and the story files that pass on the TypeScript program.
export const untranslated = 'specs/port/untranslated.txt';
const compared = 'specs/port/compared.txt';
const passing = 'specs/port/stories-passing.txt';

export function lines(text: string): readonly string[] {
    return text.split('\n').filter((line) => line.trim() !== '');
}

// value: a floor of the port: a count that only rises, named for what it counts.
export type Floor = { readonly count: number; readonly direction: 'floor'; readonly name: string };

// invariant: a floor of the port leaves only with the port: while `untranslated.txt` is in the tree, the file a floor
// counts is too, or the count is refused rather than read as gone.
function floor(
    files: Files,
    given: {
        readonly count: (text: string) => number;
        readonly name: string;
        readonly path: string;
    },
): readonly Floor[] {
    const text = files.read(given.path);
    if (text === undefined) {
        if (files.read(untranslated) !== undefined) {
            throw new Error(
                `${given.path} is not in the tree while ${untranslated} is: the floor of ${given.name} leaves only with the port`,
            );
        }
        return [];
    }
    return [{ count: given.count(text), direction: 'floor', name: given.name }];
}

// invariant: the floors of the port are the compared calls, the lines of `compared.txt` that say so, and the passing
// stories, the lines of the list of the story files that pass on the TypeScript program.
export function portFloors(files: Files): readonly Floor[] {
    return [
        ...floor(files, {
            count: (text) => lines(text).filter((line) => line.endsWith(' compared')).length,
            name: 'compared',
            path: compared,
        }),
        ...floor(files, { count: (text) => lines(text).length, name: passing, path: passing }),
    ];
}
