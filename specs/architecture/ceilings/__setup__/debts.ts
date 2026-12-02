import type { Files } from '../../../__setup__/files.ts';
import { lines, untranslated } from './port.ts';

const divergences = 'specs/port/divergences.md';

// value: the three kinds of the port's debt (plan amendment 39), each its own ceiling: OWED, a call or a Go test not
// ported yet, the lines of `untranslated.txt` owed by a lot, its call lines and its other lines held apart so a call
// declared frees no slot for a test; DROPPED, the lines `dropped by` a decision of the vision; DIVERGENT, the Go tests
// the rows of `divergences.md` excuse, each counted once.
export const callLines = `${untranslated}:calls`;
export const testLines = `${untranslated}:tests`;
export const droppedLines = `${untranslated}:dropped`;
export const excusedTests = `${divergences}:go-tests`;

// value: the kinds that may rise, by lines that carry their form alone, and stand outside the debt sum; OWED only falls.
export const mayRise: ReadonlySet<string> = new Set([droppedLines, excusedTests]);

// value: a Go test as a row of `divergences.md` names it, `` `<path>_test.go` › <Name> ``; the rows themselves are
// read whole, and refused, by `specs/port/ledger/`.
const namedGoTest = /`(?<path>[^`]+_test\.go)` › (?<name>Test\w+)/gu;
const excusesGoTest = /`[^`]+_test\.go` › Test\w+/u;

// value: the form of what a line dropped or a divergent row follows: a section of DECISIONS or of STATE.md by its title
// in quotes, or, for a row, a row of the plan, `PLAN-TS-<date>.md section N` or `amendment N`; whether that section
// exists, and whether the row's test is red on the oracle's answer, is the reader's check, the two files living
// outside the repository.
const droppedForm = /^\S+::\S+ dropped by (?:DECISIONS|STATE\.md) "[^"]+": .+$/u;
const followed =
    /PLAN-TS-\d{4}-\d{2}-\d{2}\.md`? section \d+|\bamendments? \d+|DECISIONS "[^"]+"|STATE\.md "[^"]+"/u;

function cells(row: string): readonly string[] {
    return row
        .trim()
        .replace(/^\|/u, '')
        .replace(/(?<!\\)\|$/u, '')
        .split(/(?<!\\)\|/u);
}

function rowsOf(text: string): readonly string[] {
    return lines(text).filter((line) => line.startsWith('|'));
}

// invariant: the port's debt is counted while `untranslated.txt` is in the tree, and `divergences.md` leaves only with
// it.
export function portCeilings(files: Files): readonly {
    readonly count: number;
    readonly direction: 'ceiling';
    readonly name: string;
}[] {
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
    const dropped = lines(owing).filter((line) => line.includes(' dropped by '));
    const owed = lines(owing).filter((line) => !line.includes(' dropped by '));
    const calls = owed.filter((line) => line.startsWith('call::')).length;
    const goTests = new Set(
        rowsOf(rows).flatMap((row) =>
            [...row.matchAll(namedGoTest)].map(
                (one) => `${one.groups?.path ?? ''}::${one.groups?.name ?? ''}`,
            ),
        ),
    );
    return [
        { count: calls, direction: 'ceiling', name: callLines },
        { count: owed.length - calls, direction: 'ceiling', name: testLines },
        { count: dropped.length, direction: 'ceiling', name: droppedLines },
        { count: goTests.size, direction: 'ceiling', name: excusedTests },
    ];
}

// invariant: no line of the kinds that may rise lacks its form: a line dropped cites a section of DECISIONS or STATE.md
// by its title, and a row that excuses a Go test names it red on the oracle's answer, in its last cell, and the decision
// or plan row it follows, in its fourth.
export function unformed(files: Files): readonly string[] {
    const dropped = lines(files.read(untranslated) ?? '')
        .filter((line) => line.includes(' dropped by ') && !droppedForm.test(line))
        .map((line) => `${untranslated}: \`${line}\` cites no section of DECISIONS or STATE.md`);
    const divergent = rowsOf(files.read(divergences) ?? '')
        .filter((row) => {
            const said = cells(row);
            return excusesGoTest.test(said[4] ?? '') && !followed.test(said[3] ?? '');
        })
        .map(
            (row) =>
                `${divergences}: the row ${cells(row)[0]?.trim() ?? ''} excuses a Go test and names no decision or plan row it follows`,
        );
    return [...dropped, ...divergent];
}
