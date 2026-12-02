import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: a test a ledger names: the file of the repository that holds it, and its name as that file writes it.
export type Named = { readonly name: string; readonly path: string };

// value: one row of `divergences.md`: its section, what differs, and for a row of the two engines the line asked with
// the oracle's exact answer and the port's; the path from the home for a row of the files left; what asked for it, the
// tests red on the oracle's answer, and the line of the file it stands on.
export type Divergence = {
    readonly asked: string;
    readonly by: string;
    readonly left: string;
    readonly line: number;
    readonly now: string;
    readonly oracle: string;
    readonly section: string;
    readonly subject: string;
    readonly tests: readonly Named[];
};

// value: the section whose rows the differential reads as answers: each writes the line asked, then the oracle's answer
// and the port's, each exactly as told, the end of its line left out.
export const engines = 'The two engines';

// value: the section whose rows the differential reads as paths: each writes the path from the home it lets differ.
export const filesLeft = 'The files left';

// value: one line of `untranslated.txt`: the Go test with no twin, the lot of the plan that owes it, and why.
export type Untranslated = Named & {
    readonly line: number;
    readonly owner: string;
    readonly reason: string;
};

const cells = 5;
const named = /^`(?<path>[^`]+)` › (?<name>.+)$/u;
const owedLine = /^(?<path>\S+)::(?<name>\S+) owed by (?<owner>[A-Z0-9-]+): (?<reason>.+)$/u;

// invariant: a cell ends at a bar no backslash escapes, and `\|` inside a cell is a bar of its text.
function split(text: string): string[] {
    return text
        .trim()
        .replace(/^\|/u, '')
        .replace(/(?<!\\)\|$/u, '')
        .split(/(?<!\\)\|/u)
        .map((cell) => cell.trim().replaceAll('\\|', '|'));
}

// value: the text of a cell that is one span in backticks and nothing else, or nothing.
function exact(cell: string): string | undefined {
    return /^`(?<text>[^`]+)`$/u.exec(cell)?.groups?.text;
}

function tests(cell: string): readonly Named[] | undefined {
    const found = cell.split('<br>').map((one) => named.exec(one.trim()));
    if (found.length === 0 || found.some((one) => one === null)) {
        return undefined;
    }
    return found.map((one) => ({ name: one?.groups?.name ?? '', path: one?.groups?.path ?? '' }));
}

// invariant: a row of the two engines is three exact cells, the line asked, a line with a call, then the oracle's
// answer and the port's; anything else in one of them refuses the row, so no row lets an answer through unread.
function answered(
    said: readonly string[],
    where: string,
): { readonly asked: string; readonly now: string; readonly oracle: string } | string {
    const asked = exact(said[0] ?? '');
    const oracle = exact(said[1] ?? '');
    const now = exact(said[2] ?? '');
    if (asked === undefined || !asked.startsWith('{"call":')) {
        return `${where}: a row of ${engines} writes the line asked in backticks, alone in its cell`;
    }
    if (oracle === undefined || now === undefined) {
        return `${where}: a row of ${engines} writes the oracle's answer and the port's, each exactly as told, in backticks, alone in its cell`;
    }
    return { asked, now, oracle };
}

function divergence(section: string, text: string, line: number): Divergence | string {
    const said = split(text);
    const where = `divergences.md:${String(line)}`;
    if (said.length !== cells) {
        return `${where}: a row of ${String(said.length)} cells, where a section holds ${String(cells)}`;
    }
    const subject = said[0] ?? '';
    const by = said[3] ?? '';
    const red = said[4] ?? '';
    const found = tests(red);
    if (found === undefined) {
        return `${where}: \`${red}\` names no test as \`<path>\` › <name>`;
    }
    if (by === '') {
        return `${where}: the row says nothing of what asked for it`;
    }
    const left = section === filesLeft ? (exact(subject) ?? '') : '';
    if (section === filesLeft && left === '') {
        return `${where}: a row of ${filesLeft} writes the path from the home in backticks, alone in its cell`;
    }
    if (section !== engines) {
        return { asked: '', by, left, line, now: '', oracle: '', section, subject, tests: found };
    }
    const told = answered(said, where);
    return typeof told === 'string'
        ? told
        : { ...told, by, left, line, section, subject, tests: found };
}

// invariant: a row is a line of a table under a `##` heading, past its head and its rule; every other line is prose.
export function divergences(text: string): {
    readonly refused: readonly string[];
    readonly rows: readonly Divergence[];
} {
    const rows: Divergence[] = [];
    const refused: string[] = [];
    let section = '';
    let seen = 0;
    for (const [index, line] of text.split('\n').entries()) {
        if (line.startsWith('## ')) {
            section = line.slice(3).trim();
            seen = 0;
        } else if (line.startsWith('|')) {
            seen += 1;
            if (seen > 2) {
                const read = divergence(section, line, index + 1);
                if (typeof read === 'string') {
                    refused.push(read);
                } else {
                    rows.push(read);
                }
            }
        }
    }
    return { refused, rows };
}

export function untranslated(text: string): {
    readonly lines: readonly Untranslated[];
    readonly refused: readonly string[];
} {
    const lines: Untranslated[] = [];
    const refused: string[] = [];
    for (const [index, line] of text.split('\n').entries()) {
        if (line === '') {
            continue;
        }
        const read = owedLine.exec(line);
        if (read === null) {
            refused.push(
                `untranslated.txt:${String(index + 1)}: \`${line}\` is no \`<path>::<name> owed by <lot>: <reason>\``,
            );
        } else {
            const { name = '', owner = '', path = '', reason = '' } = read.groups ?? {};
            lines.push({ line: index + 1, name, owner, path, reason });
        }
    }
    return { lines, refused };
}

// value: the lots of the plan, by `lots.txt` as `make port-lots` writes it: past its first line, one a line, its id
// before the colon; a file whose first line is not the generator's names no lot.
export function lots(text: string): ReadonlySet<string> {
    const [head = '', ...rest] = text.split('\n');
    if (!/^# generated by make port-lots from \S+ sha256 [0-9a-f]{64} and \S+ sha256 [0-9a-f]{64}; never written by hand$/u.test(head)) {
        return new Set();
    }
    return new Set(rest.filter((line) => line !== '').map((line) => line.split(':')[0] ?? ''));
}

function holds(root: string, path: string): string | undefined {
    const file = join(root, path);
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
}

function escaped(name: string): string {
    return name.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

// value: how a test file of each language declares a test of a name: `test('<name>'` (or `it`, `test.each(...)`) in
// TypeScript, `func Test<Name>(` in Go, `#[test] fn <name>(` in Rust, and a fixture of the rules' bites by the rule
// it `breaks`.
function declares(path: string, name: string): RegExp | undefined {
    const quoted = String.raw`(['"\x60])${escaped(name)}\1`;
    if (/\.test\.tsx?$/u.test(path)) {
        return new RegExp(String.raw`\b(?:test|it)(?:\.each[\s\S]*?\))?\(\s*${quoted}`, 'u');
    }
    if (path.startsWith('specs/architecture/bites/__fixtures__/') && path.endsWith('.ts')) {
        return new RegExp(String.raw`\bbreaks:\s*${quoted}`, 'u');
    }
    if (path.endsWith('_test.go') && name.startsWith('Test')) {
        return new RegExp(String.raw`^func ${escaped(name)}\(`, 'mu');
    }
    if (path.endsWith('_test.rs') || path.includes('/tests/')) {
        return new RegExp(String.raw`#\[test\]\s*\n\s*fn ${escaped(name)}\(`, 'u');
    }
    return undefined;
}

// value: the folder of the ledgers, whose files never stand for a test.
const ledgers = 'specs/port/';

// invariant: a test is held when a test file of the repository, never a ledger, declares a test of its very name.
export function held(root: string, given: readonly Named[]): readonly string[] {
    return given.flatMap((one) => {
        const text = holds(root, one.path);
        if (text === undefined) {
            return [`${one.path} is no file of the repository`];
        }
        const declared = declares(one.path, one.name);
        if (one.path.startsWith(ledgers) || declared === undefined) {
            return [`${one.path} is no test file a ledger may name`];
        }
        return declared.test(text) ? [] : [`${one.path} declares no test named \`${one.name}\``];
    });
}

// value: the path a line of `untranslated.txt` names for a file the oracle's engine leaves in its home and the port's
// does not yet: `differential::<path from the home>`, which the differential holds, never a file of the repository.
export const leftBy = 'differential';

// value: the path a line of `untranslated.txt` names for a call the oracle composes and the port does not declare
// yet: `call::<name>`, which the differential holds to both lists, never a file of the repository.
export const callBy = 'call';

// value: the floors of the port: the calls the differential compares may only rise, and the lines of
// `untranslated.txt` only fall, each written as `<what> <count>` in `floors.txt`.
export type Floors = { readonly compared: number; readonly untranslated: number };

export function floors(text: string): Floors | string {
    const read = new Map(
        text
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => {
                const [what = '', count = ''] = line.split(' ');
                return [what, /^\d+$/u.test(count) ? Number(count) : Number.NaN] as const;
            }),
    );
    const compared = read.get('compared') ?? Number.NaN;
    const untranslated = read.get('untranslated') ?? Number.NaN;
    return read.size === 2 && Number.isInteger(compared) && Number.isInteger(untranslated)
        ? { compared, untranslated }
        : 'floors.txt is two lines, `compared <count>` and `untranslated <count>`';
}

// invariant: a ratchet only tightens: fewer calls compared, or more lines untranslated, than the floors fail; more
// calls compared, or fewer lines untranslated, fail too until the floors are written again at the new count.
export function ratcheted(kept: Floors, now: Floors): readonly string[] {
    return [
        ...(now.compared < kept.compared
            ? [`${String(now.compared)} calls are compared, below the floor of ${String(kept.compared)}`]
            : []),
        ...(now.compared > kept.compared
            ? [`${String(now.compared)} calls are compared: raise the floor of ${String(kept.compared)} to them`]
            : []),
        ...(now.untranslated > kept.untranslated
            ? [`${String(now.untranslated)} lines are untranslated, above the floor of ${String(kept.untranslated)}`]
            : []),
        ...(now.untranslated < kept.untranslated
            ? [`${String(now.untranslated)} lines are untranslated: lower the floor of ${String(kept.untranslated)} to them`]
            : []),
    ];
}

// value: whether a file holds what a line of `untranslated.txt` names: a Go test file its test function,
// `func Test<Name>(`, at the start of a line; a file that is no Go and no ledger the name in quotes.
function names(path: string, name: string, text: string): boolean {
    if (path.endsWith('.go')) {
        return (
            path.endsWith('_test.go') &&
            name.startsWith('Test') &&
            new RegExp(String.raw`^func ${escaped(name)}\(`, 'mu').test(text)
        );
    }
    return !path.startsWith(ledgers) && text.includes(`"${name}"`);
}

// invariant: a line is owed when its file holds the test it names, and the lot that owes it is a lot of the plan
// not yet merged; a file left and a call are the differential's to hold, which fails on one no longer owed.
export function owed(
    root: string,
    lines: readonly Untranslated[],
    plan: ReadonlySet<string>,
    merged: ReadonlySet<string> = new Set(),
): readonly string[] {
    return lines.flatMap((one) => {
        const held =
            one.path === leftBy ||
            (one.path === callBy && /^[a-z]+\.[a-z-]+$/u.test(one.name)) ||
            names(one.path, one.name, holds(root, one.path) ?? '');
        const missing = held
            ? []
            : [`${one.path} holds no ${one.path.endsWith('.go') ? 'Go test' : 'line'} ${one.name}`];
        const where = `untranslated.txt:${String(one.line)}: ${one.name} is owed by ${one.owner}`;
        const unplanned = merged.has(one.owner)
            ? [`${where}, a lot already merged`]
            : plan.has(one.owner)
              ? []
              : [`${where}, which is no lot of the plan`];
        return [...missing, ...unplanned];
    });
}
