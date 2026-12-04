import { digest } from './lots.ts';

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

// value: the section whose rows the replay reads as answers: each writes a line of the recording, then the oracle's
// answer as the recording keeps it and the port's engine's, each exactly as told, the end of its line left out.
export const recordedRows = 'The recordings';

// value: the section whose rows the differential reads as reads of the hypervisor: each writes, in backticks, the
// programs and verbs that only read it (`tart list`), which the settled world compares by presence, never by count.
export const settledReads = 'The settled world';

// value: the section whose rows the differential reads as calls the port declares and the oracle never composed: each
// writes the call it adds in backticks, alone in its cell.
export const addedCalls = 'The calls the port adds';

// value: the calls the rows of the calls the port adds name.
export function addedOf(rows: readonly Divergence[]): readonly string[] {
    return rows.filter((one) => one.section === addedCalls).map((one) => one.subject.slice(1, -1));
}

// value: the reads of the hypervisor a row of the settled world names, each a span in backticks of its first cell.
export function readsOf(rows: readonly Divergence[]): readonly string[] {
    return rows.filter((one) => one.section === settledReads).flatMap((one) => spans(one.subject));
}

// value: one line of `untranslated.txt`: the Go test with no twin, and why; for a line owed, the lot of the plan that
// owes it, for a line dropped (plan amendment 38), the section of DECISIONS or STATE.md it cites, the other one empty.
export type Untranslated = Named & {
    readonly dropped: string;
    readonly line: number;
    readonly owner: string;
    readonly reason: string;
};

type Row = Pick<Divergence, 'by' | 'line' | 'section' | 'subject' | 'tests'>;

const cells = 5;
const blank = { asked: '', left: '', now: '', oracle: '' };
const named = /^`(?<path>[^`]+)` › (?<name>.+)$/u;
const owedLine = /^(?<path>\S+)::(?<name>\S+) owed by (?<owner>[A-Z0-9-]+): (?<reason>.+)$/u;
const droppedLine =
    /^(?<path>\S+)::(?<name>\S+) dropped by (?<dropped>(?:DECISIONS|STATE\.md) "[^"]+"): (?<reason>.+)$/u;

// invariant: a cell ends at a bar no backslash escapes, and `\|` inside a cell is a bar of its text.
function split(text: string): string[] {
    return text
        .trim()
        .replace(/^\|/u, '')
        .replace(/(?<!\\)\|$/u, '')
        .split(/(?<!\\)\|/u)
        .map((cell) => cell.trim().replaceAll(String.raw`\|`, '|'));
}

// value: the text of a cell that is one span in backticks and nothing else, or nothing; a text that holds a backtick is
// written between two backticks, with a space on each side as Markdown writes such a span, or with none as the
// formatter writes one whose text neither begins nor ends with a backtick or a space; no form holds two backticks in a
// row, which would end the span.
function exact(cell: string): string | undefined {
    const text =
        /^`(?<text>[^`]+)`$/u.exec(cell)?.groups?.text ??
        /^`` (?<text>.*[^ ]) ``$/u.exec(cell)?.groups?.text ??
        /^``(?<text>[^` ](?:.*[^` ])?)``$/u.exec(cell)?.groups?.text;
    return text?.includes('``') === true ? undefined : text;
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
    section: string,
): string | { readonly asked: string; readonly now: string; readonly oracle: string } {
    const asked = exact(said[0] ?? '');
    const oracle = exact(said[1] ?? '');
    const now = exact(said[2] ?? '');
    if (asked === undefined || !asked.startsWith('{"call":')) {
        return `${where}: a row of ${section} writes the line asked in backticks, alone in its cell`;
    }
    if (oracle === undefined || now === undefined) {
        return `${where}: a row of ${section} writes the oracle's answer and the port's, each exactly as told, in backticks, alone in its cell`;
    }
    return { asked, now, oracle };
}

function ofEngines(row: Row, said: readonly string[], where: string): Divergence | string {
    const told = answered(said, where, row.section);
    return typeof told === 'string' ? told : { ...blank, ...told, ...row };
}

// invariant: a row of the files left writes its path alone in backticks; its Now cell may pin the port's very entry, a
// span in backticks that is that path, then its kind, its mode and its sum, as the differential reads a home: a path
// both engines leave otherwise passes only by that entry.
function ofFiles(row: Row, now: string, where: string): Divergence | string {
    const left = exact(row.subject) ?? '';
    return left === ''
        ? `${where}: a row of ${filesLeft} writes the path from the home in backticks, alone in its cell`
        : {
              ...blank,
              ...row,
              left,
              now: spans(now).find((one) => one.startsWith(`${left} `)) ?? '',
          };
}

// value: the reads of the hypervisor that change nothing of its world, the only spans a row of the settled world may
// name (amendment 108 (a)); a program alone or a verb that acts would let every run of it pass by presence.
export const hypervisorReads: ReadonlySet<string> = new Set(['tart list', 'tart ip', 'tart get']);

function spans(cell: string): readonly string[] {
    return [...cell.matchAll(/`(?<read>[^`]+)`/gu)].map((one) => one.groups?.read ?? '');
}

function ofSettled(row: Row, where: string): Divergence | string {
    const given = spans(row.subject);
    const other = given.filter((one) => !hypervisorReads.has(one));
    const said = `${where}: a row of ${settledReads} names in backticks only reads of the hypervisor that change nothing, ${[...hypervisorReads].map((one) => `\`${one}\``).join(', ')}`;
    if (given.length === 0) {
        return `${said}, and names none`;
    }
    return other.length > 0
        ? `${said}, never ${other.map((one) => `\`${one}\``).join(', ')}`
        : { ...blank, ...row };
}

function divergence(section: string, text: string, line: number): Divergence | string {
    const said = split(text);
    const where = `divergences.md:${String(line)}`;
    if (said.length !== cells) {
        return `${where}: a row of ${String(said.length)} cells, where a section holds ${String(cells)}`;
    }
    const by = said[3] ?? '';
    const red = said[4] ?? '';
    const found = tests(red);
    if (found === undefined) {
        return `${where}: \`${red}\` names no test as \`<path>\` › <name>`;
    }
    if (by === '') {
        return `${where}: the row says nothing of what asked for it`;
    }
    return ofSection({ by, line, section, subject: said[0] ?? '', tests: found }, said, where);
}

function ofAdded(row: Row, where: string): Divergence | string {
    return /^`[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*`$/u.test(row.subject)
        ? { ...blank, ...row }
        : `${where}: a row of ${addedCalls} writes the call it adds in backticks, alone in its cell`;
}

function ofSection(row: Row, said: readonly string[], where: string): Divergence | string {
    if (row.section === engines || row.section === recordedRows) {
        return ofEngines(row, said, where);
    }
    if (row.section === settledReads) {
        return ofSettled(row, where);
    }
    if (row.section === addedCalls) {
        return ofAdded(row, where);
    }
    return row.section === filesLeft ? ofFiles(row, said[2] ?? '', where) : { ...blank, ...row };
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
        const read = owedLine.exec(line) ?? droppedLine.exec(line);
        if (read === null) {
            refused.push(
                `untranslated.txt:${String(index + 1)}: \`${line}\` is no \`<path>::<name> owed by <lot>: <reason>\`, nor \`<path>::<name> dropped by DECISIONS "<title>": <reason>\` (or \`STATE.md "<title>"\`)`,
            );
        } else {
            const {
                dropped = '',
                name = '',
                owner = '',
                path = '',
                reason = '',
            } = read.groups ?? {};
            lines.push({ dropped, line: index + 1, name, owner, path, reason });
        }
    }
    return { lines, refused };
}

// value: the lots of the plan, by `lots.txt` as `make port-lots` writes it: past its first line, one a line, its id
// before the colon; a file whose first line is not the generator's, or whose lots are not the list its first line
// sums, names no lot.
export function lots(text: string): ReadonlySet<string> {
    const cut = text.indexOf('\n');
    const head = cut === -1 ? text : text.slice(0, cut);
    const body = cut === -1 ? '' : text.slice(cut + 1);
    const summed =
        /^# generated by make port-lots from \S+ sha256 [0-9a-f]{64} and \S+ sha256 [0-9a-f]{64}, listing sha256 (?<listing>[0-9a-f]{64}); never written by hand$/u.exec(
            head,
        )?.groups?.listing;
    if (summed === undefined || summed !== digest(body)) {
        return new Set();
    }
    return new Set(
        body
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => line.split(':')[0] ?? ''),
    );
}
