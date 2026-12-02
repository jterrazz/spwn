import type { Files } from '../../../__setup__/files.ts';

// value: the files of the port, deleted with the Go: the oracle's tests with no twin yet, the deliberate differences,
// the calls the differential compares, and the story files that pass on the TypeScript program.
export const untranslated = 'specs/port/untranslated.txt';
const divergences = 'specs/port/divergences.md';
const compared = 'specs/port/compared.txt';
const passing = 'specs/port/stories-passing.txt';

// value: the three ceilings of the port: the lines of `untranslated.txt` that owe a call, those that owe anything else
// (a Go test, a file left, a recorded line), and the Go tests the rows of `divergences.md` excuse. The last stands
// outside the debt sum: it is a count of its own, which only falls.
export const callLines = `${untranslated}:calls`;
export const testLines = `${untranslated}:tests`;
export const excusedTests = `${divergences}:go-tests`;

// value: a Go test as a row of `divergences.md` names it, `` `<path>_test.go` › <Name> ``; the rows themselves are
// read whole, and refused, by `specs/port/ledger/`.
const namedGoTest = /`(?<path>[^`]+_test\.go)` › (?<name>Test\w+)/gu;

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

// value: a ceiling of the port: a count that only falls, named for what it counts.
export type Ceiling = {
    readonly count: number;
    readonly direction: 'ceiling';
    readonly name: string;
};

// invariant: the ceilings of the port are counted while `untranslated.txt` is in the tree, and `divergences.md` leaves
// only with it: its call lines and its other lines each held apart, so a call declared frees no slot for a test owed;
// and the Go tests the rows of `divergences.md` name, each counted once, whatever rows name it.
export function portCeilings(files: Files): readonly Ceiling[] {
    const owing = files.read(untranslated);
    if (owing === undefined) {
        return [];
    }
    const rows = files.read(divergences);
    if (rows === undefined) {
        throw new Error(
            `${divergences} is not in the tree while ${untranslated} is: the Go tests it excuses leave only with the port`,
        );
    }
    const owed = lines(owing);
    const goTests = new Set(
        lines(rows)
            .filter((line) => line.startsWith('|'))
            .flatMap((line) =>
                [...line.matchAll(namedGoTest)].map(
                    (one) => `${one.groups?.path ?? ''}::${one.groups?.name ?? ''}`,
                ),
            ),
    );
    const calls = owed.filter((line) => line.startsWith('call::')).length;
    return [
        { count: calls, direction: 'ceiling', name: callLines },
        { count: owed.length - calls, direction: 'ceiling', name: testLines },
        { count: goTests.size, direction: 'ceiling', name: excusedTests },
    ];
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
