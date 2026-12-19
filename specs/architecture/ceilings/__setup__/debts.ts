import type { Files } from '../../../__setup__/files.ts';
import { owedFile } from '../../__setup__/channels.ts';
import { listFile } from '../../__setup__/rules/oldprogram.ts';
import { patchedFile } from '../../__setup__/rules/patched.ts';
import { lines, untranslated } from './port.ts';

const divergences = 'specs/port/divergences.md';

// value: the three kinds of the port's debt (plan amendment 39), each its own ceiling: OWED, a call or a Go test not
// ported yet, the lines of `untranslated.txt` owed by a lot, its call lines (with the stores of the memory a call's
// answer names, `store::`, PLAN-TS amendment 76) and its other lines held apart so a call declared frees no slot for a
// test; DROPPED, the lines `dropped by` a decision of the vision; DIVERGENT, the Go tests
// the rows of `divergences.md` excuse, each counted once, and the rows that let a line of an engine differ, those of
// "The two engines" and "The recordings".
export const callLines = `${untranslated}:calls`;
export const testLines = `${untranslated}:tests`;
export const droppedLines = `${untranslated}:dropped`;
export const excusedTests = `${divergences}:go-tests`;
export const excusedLines = `${divergences}:lines`;

// value: the kinds that may rise, by lines that carry their form alone, and stand outside the debt sum; OWED only falls.
// DIVERGENT counts the patched dependencies beside the three of the port (plan amendment 40): the lines of
// `specs/architecture/patched.txt`, each a name, an exact version, the sha256 of its patch, a record and an amendment,
// which rule I-10 reads whole and refuses when a line lacks one.
export const droppedCases = 'packages/test/systems/dropped.txt';

// value: the cases the emulator drops, each a line of `packages/test/systems/dropped.txt`, `<case>: dropped by amendment <N>`,
// DROPPED debt too (plan amendment 44): the Go kit reads those files unchanged, and the list rises by a line that
// cites its amendment alone.
const droppedCase = /^\S+\.spec\.yaml: dropped by amendment \d+$/u;

// value: the story files of the command line the port drops, each a line of `specs/port/stories-dropped.txt`,
// `<file> dropped by DECISIONS "<title>": <reason>` (or `STATE.md "<title>"`), DROPPED debt too (plan amendment 66): the
// stories runner reports them dropped, never passing or failing, and the list rises by a line that cites its section
// alone.
export const droppedStories = 'specs/port/stories-dropped.txt';
const droppedStory = /^\S+\.spec\.yaml dropped by (?:DECISIONS|STATE\.md) "[^"]+": .+$/u;

// value: the story files the list drops, each the first word of its line.
export function storiesDropped(files: Files): ReadonlySet<string> {
    return new Set(lines(files.read(droppedStories) ?? '').map((line) => line.split(' ')[0] ?? ''));
}

export const mayRise: ReadonlySet<string> = new Set([
    droppedCases,
    droppedLines,
    droppedStories,
    excusedTests,
    excusedLines,
    patchedFile,
]);

// value: the files that still name the old program, each a line of `specs/port/station-words.txt` with the lot that
// clears it (plan amendment 71): a count of its own that only falls and stands outside the debt sum, since the list is
// new with the rule and no list of the base it could replace; rule I-34 reads the lines, and the file leaves with the
// lots that clear them.
export const oldProgramList = listFile;

export function oldProgramCeilings(files: Files): readonly {
    readonly count: number;
    readonly direction: 'ceiling';
    readonly name: string;
}[] {
    const listed = files.read(listFile);
    return listed === undefined
        ? []
        : [{ count: lines(listed).length, direction: 'ceiling', name: listFile }];
}

// value: the files that still name a channel outside its table, each a line of `specs/architecture/channels/owed.txt`
// with the lot that draws its names from the table (plan amendment 183): a count of its own that only falls and stands
// outside the debt sum, since the list is new with its suite and replaces no list of the base.
export const channelsList = owedFile;

export function channelsCeilings(files: Files): readonly {
    readonly count: number;
    readonly direction: 'ceiling';
    readonly name: string;
}[] {
    const listed = files.read(owedFile);
    return listed === undefined
        ? []
        : [{ count: lines(listed).length, direction: 'ceiling', name: owedFile }];
}

// value: the patched dependencies, a count while the file is in the tree; the file is the rule's, and may be absent.
export function patchedCeilings(files: Files): readonly {
    readonly count: number;
    readonly direction: 'ceiling';
    readonly name: string;
}[] {
    const patched = files.read(patchedFile);
    return patched === undefined
        ? []
        : [{ count: lines(patched).length, direction: 'ceiling', name: patchedFile }];
}

// value: the sections of `divergences.md` whose rows let a line of an engine differ.
const lineSections = new Set(['The two engines', 'The recordings']);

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

// value: each row of a table of `divergences.md` with the `##` section it stands under, past each table's head and rule.
function rowsOf(text: string): readonly { readonly row: string; readonly section: string }[] {
    const found: { row: string; section: string }[] = [];
    let section = '';
    let seen = 0;
    for (const line of lines(text)) {
        if (line.startsWith('## ')) {
            section = line.slice(3).trim();
            seen = 0;
        } else if (line.startsWith('|')) {
            seen += 1;
            if (seen > 2) {
                found.push({ row: line, section });
            }
        }
    }
    return found;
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
    const calls = owed.filter(
        (line) => line.startsWith('call::') || line.startsWith('store::'),
    ).length;
    const goTests = new Set(
        rowsOf(rows).flatMap(({ row }) =>
            [...row.matchAll(namedGoTest)].map(
                (one) => `${one.groups?.path ?? ''}::${one.groups?.name ?? ''}`,
            ),
        ),
    );
    const lineRows = rowsOf(rows).filter((one) => lineSections.has(one.section)).length;
    const stories = files.read(droppedStories);
    return [
        { count: calls, direction: 'ceiling', name: callLines },
        { count: owed.length - calls, direction: 'ceiling', name: testLines },
        { count: dropped.length, direction: 'ceiling', name: droppedLines },
        { count: goTests.size, direction: 'ceiling', name: excusedTests },
        { count: lineRows, direction: 'ceiling', name: excusedLines },
        ...(stories === undefined
            ? []
            : [
                  {
                      count: lines(stories).length,
                      direction: 'ceiling' as const,
                      name: droppedStories,
                  },
              ]),
    ];
}

// invariant: no line of the kinds that may rise lacks its form: a line dropped cites a section of DECISIONS or STATE.md
// by its title, and a row that excuses a Go test (named red on the oracle's answer, in its last cell) or lets a line of
// an engine differ names the decision or plan row it follows, in its fourth.
export function unformed(files: Files): readonly string[] {
    const dropped = lines(files.read(untranslated) ?? '')
        .filter((line) => line.includes(' dropped by ') && !droppedForm.test(line))
        .map((line) => `${untranslated}: \`${line}\` cites no section of DECISIONS or STATE.md`);
    const divergent = rowsOf(files.read(divergences) ?? '').flatMap(({ row, section }) => {
        const said = cells(row);
        const what = lineSections.has(section)
            ? 'lets a line differ'
            : excusesGoTest.test(said[4] ?? '')
              ? 'excuses a Go test'
              : '';
        return what === '' || followed.test(said[3] ?? '')
            ? []
            : [
                  `${divergences}: the row ${said[0]?.trim() ?? ''} ${what} and names no decision or plan row it follows`,
              ];
    });
    const cases = lines(files.read(droppedCases) ?? '')
        .filter((line) => !droppedCase.test(line))
        .map((line) => `${droppedCases}: \`${line}\` cites no amendment`);
    const stories = lines(files.read(droppedStories) ?? '')
        .filter((line) => !droppedStory.test(line))
        .map((line) => `${droppedStories}: \`${line}\` cites no section of DECISIONS or STATE.md`);
    return [...dropped, ...cases, ...stories, ...divergent];
}
