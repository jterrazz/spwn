import { debtsOf } from '../../__setup__/bites.ts';
import type { Files } from '../../../__setup__/files.ts';
import {
    commandsOf,
    notOpenSentence,
    ownList,
    runsOf,
    standsFor,
} from '../../../__setup__/told.ts';

// value: which way a count may move: a ceiling only falls (a debt), a floor only rises (a gain).
export type Direction = 'ceiling' | 'floor';

// value: one count the ratchet holds: what is counted, which way it may move, and the count written down.
export type Count = {
    readonly count: number;
    readonly direction: Direction;
    readonly name: string;
};

// value: the file the counts are written in, one `<name> <ceiling|floor> <count>` a line.
export const ceilingsFile = 'specs/architecture/ceilings.txt';

// value: a count measured on the tree, with what it stands for when that is more than its file's lines.
export type Measured = Count & { readonly beyond?: readonly string[] };

// invariant: a file of counts is read whole or refused: each line its name, its direction and a whole count, and no
// name twice.
export function countsOf(text: string): {
    readonly counts: readonly Count[];
    readonly refused: readonly string[];
} {
    const counts: Count[] = [];
    const refused: string[] = [];
    for (const [index, line] of text.split('\n').entries()) {
        const [name = '', direction = '', count = '', ...rest] = line.split(' ');
        if (line === '') {
            continue;
        }
        if (
            (direction !== 'ceiling' && direction !== 'floor') ||
            !/^\d+$/u.test(count) ||
            name === '' ||
            rest.length > 0
        ) {
            refused.push(
                `ceilings.txt:${String(index + 1)}: \`${line}\` is no \`<name> <ceiling|floor> <count>\``,
            );
        } else if (counts.some((one) => one.name === name)) {
            refused.push(`ceilings.txt:${String(index + 1)}: ${name} is written twice`);
        } else {
            counts.push({ count: Number(count), direction, name });
        }
    }
    return { counts, refused };
}

const said = String;

function against(now: Measured, kept: Count): readonly string[] {
    const beyond =
        now.beyond === undefined || now.beyond.length === 0
            ? ''
            : ` (beyond its lines: ${now.beyond.join('; ')})`;
    if (now.direction !== kept.direction) {
        return [
            `${now.name} is a ${now.direction}, and ceilings.txt writes it as a ${kept.direction}`,
        ];
    }
    if (now.count === kept.count) {
        return [];
    }
    const rising = now.count > kept.count;
    if (now.direction === 'ceiling') {
        return rising
            ? [
                  `${now.name} counts ${said(now.count)}, above its ceiling of ${said(kept.count)}${beyond}`,
              ]
            : [
                  `${now.name} counts ${said(now.count)}: lower its ceiling of ${said(kept.count)} to it`,
              ];
    }
    return rising
        ? [`${now.name} counts ${said(now.count)}: raise its floor of ${said(kept.count)} to it`]
        : [`${now.name} counts ${said(now.count)}, below its floor of ${said(kept.count)}`];
}

// invariant: every count measured has its line, at exactly its count: a debt above its ceiling or a gain below its
// floor fails, and so does a move the right way left unwritten, so a lot that lowers a count lowers its ceiling in the
// same commit; a line that counts nothing fails too.
export function held(kept: readonly Count[], measured: readonly Measured[]): readonly string[] {
    const names = new Set(measured.map((one) => one.name));
    return [
        ...measured.flatMap((now) => {
            const line = kept.find((one) => one.name === now.name);
            return line === undefined
                ? [`${now.name} counts ${said(now.count)} and has no line in ceilings.txt`]
                : against(now, line);
        }),
        ...kept
            .filter((one) => !names.has(one.name))
            .map((one) => `${one.name} is a line of ceilings.txt that counts nothing`),
    ];
}

// value: the two APIs, each a number that is a ceiling of its own and no debt: the extension API's and the plugin API's.
const apis = [
    { name: 'api', path: 'core/extension/api.txt' },
    { name: 'plugin-api', path: 'core/plugin/api.txt' },
];
const numbers = new Set(apis.map((one) => one.name));

// invariant: a ceiling never rises, a floor never falls, a count keeps its direction, and a count leaves the file only
// with what it counted.
function moved(was: Count, now: readonly Count[], counted: ReadonlySet<string>): readonly string[] {
    const is = now.find((one) => one.name === was.name);
    if (is === undefined) {
        return counted.has(was.name)
            ? [`the ${was.direction} of ${was.name} left ceilings.txt, and it still counts`]
            : [];
    }
    if (is.direction !== was.direction) {
        return [`${was.name} turned from a ${was.direction} into a ${is.direction}`];
    }
    if (was.direction === 'ceiling' && is.count > was.count) {
        return [`the ceiling of ${was.name} rose from ${said(was.count)} to ${said(is.count)}`];
    }
    return was.direction === 'floor' && is.count < was.count
        ? [`the floor of ${was.name} fell from ${said(was.count)} to ${said(is.count)}`]
        : [];
}

function debtOf(counts: readonly Count[]): number {
    return counts
        .filter((one) => one.direction === 'ceiling' && !numbers.has(one.name))
        .reduce((sum, one) => sum + one.count, 0);
}

// invariant: the whole debt never grows from the base branch: the ceilings but the API numbers sum to no more than the
// base's, so a list renamed, moved or new cannot carry more lines than the lists it replaces.
function grown(base: readonly Count[], now: readonly Count[]): readonly string[] {
    const was = debtOf(base);
    const is = debtOf(now);
    return is > was
        ? [
              `the ceilings sum to ${said(is)}, above the ${said(was)} of the base branch: no list, renamed or new, grows the debt`,
          ]
        : [];
}

// invariant: no count moves the wrong way from the base branch, and the sum of the ceilings never rises.
export function loosened(
    base: readonly Count[],
    now: readonly Count[],
    counted: ReadonlySet<string>,
): readonly string[] {
    return [...base.flatMap((was) => moved(was, now, counted)), ...grown(base, now)];
}

// value: the names of the lists that hold a debt, wherever in the tree they are; the folders no count looks in
// wherever they are (the proofs' fixtures, the leaving tree, what an install puts down); and the folders a build or a
// fuzz writes, skipped at their own place alone.
const lists = new Set(['declared.txt', 'pending.txt', 'typed.txt', 'unattested.txt']);
const debts = 'baseline.txt';
const unread = new Set(['.artifacts', '.git', '__fixtures__', '__legacy__', 'node_modules']);
const built = new Set([
    'app/desktop/dist',
    'app/desktop/native/target',
    'native/door/target',
    'specs/port/schema-fuzz/testdata',
]);

function found(files: Files, folder: string): readonly string[] {
    return files
        .list(folder)
        .filter((entry) => !unread.has(entry.name))
        .flatMap((entry) => {
            const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
            if (built.has(path)) {
                return [];
            }
            if (entry.folder) {
                return found(files, path);
            }
            return lists.has(entry.name) || entry.name === debts ? [path] : [];
        });
}

function lines(text: string): readonly string[] {
    return text.split('\n').filter((line) => line.trim() !== '');
}

// value: the files of the port, deleted with the Go: the calls the differential compares, and the oracle's tests with
// no twin yet.
const compared = 'specs/port/compared.txt';
const untranslated = 'specs/port/untranslated.txt';

const commandsPage = 'docs/reference/commands.md';
const messagesFile = 'app/cli/messages.yaml';

function needed(files: Files, path: string, why: string): string {
    const text = files.read(path);
    if (text === undefined) {
        throw new Error(`${path} is not in the tree, and ${why}`);
    }
    return text;
}

function storiesBeyond(files: Files, list: string, text: string): readonly string[] {
    const why = `${list} is counted with the lines a not-open run alone stands for`;
    const page = needed(files, commandsPage, why);
    const messages = needed(files, messagesFile, why);
    const extensions = new Set(
        files
            .list('extensions')
            .filter((entry) => entry.folder)
            .map((entry) => entry.name),
    );
    const folder = list.slice(0, list.lastIndexOf('/'));
    return standsFor(list, {
        commands: commandsOf(page, extensions),
        pending: lines(text),
        runs: runsOf(files, folder),
        sentence: notOpenSentence(messages),
    });
}

function listCount(files: Files, path: string): Measured {
    const text = files.read(path) ?? '';
    if (path.endsWith(`/${debts}`)) {
        return {
            count: debtsOf(text).reduce((sum, one) => sum + one.count, 0),
            direction: 'ceiling',
            name: path,
        };
    }
    const beyond =
        path === ownList || /^extensions\/[^/]+\/specs\/stories\/pending\.txt$/u.test(path)
            ? storiesBeyond(files, path, text)
            : [];
    return { beyond, count: lines(text).length + beyond.length, direction: 'ceiling', name: path };
}

function apiNumber(files: Files, path: string): number {
    const text = needed(files, path, 'its API number is a count of the ratchet');
    const number = /^const API = (?<number>\d+)$/mu.exec(text)?.groups?.number;
    if (number === undefined) {
        throw new Error(`${path} says no \`const API = <number>\``);
    }
    return Number(number);
}

// invariant: the floor of compared calls leaves only with the port: while `untranslated.txt` is in the tree,
// `compared.txt` is too, or the count of what the port compares is refused rather than read as gone.
function comparedCount(files: Files): readonly Measured[] {
    const text = files.read(compared);
    if (text === undefined) {
        if (files.read(untranslated) !== undefined) {
            throw new Error(
                `${compared} is not in the tree while ${untranslated} is: the floor of compared calls leaves only with the port`,
            );
        }
        return [];
    }
    const gained = lines(text).filter((line) => line.endsWith(' compared'));
    return [{ count: gained.length, direction: 'floor', name: 'compared' }];
}

// invariant: the counts of the tree: the lines of every pending or debt list, a stories list's with the lines a
// not-open run alone stands for; the crossings each rules' baseline owes; the number of each API; and, while the
// port lives, its untranslated tests (a ceiling) and its compared calls (a floor).
export function measure(files: Files): readonly Measured[] {
    const owing = files.read(untranslated) === undefined ? [] : [untranslated];
    const listed = [...found(files, ''), ...owing].map((path) => listCount(files, path));
    const numbered: Measured[] = apis.map((one) => ({
        count: apiNumber(files, one.path),
        direction: 'ceiling',
        name: one.name,
    }));
    const floors = comparedCount(files);
    return [...listed, ...numbered, ...floors].toSorted((left, right) =>
        left.name < right.name ? -1 : 1,
    );
}
