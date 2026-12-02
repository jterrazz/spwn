import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: a test a ledger names: the file of the repository that holds it, and its name as that file writes it.
export type Named = { readonly name: string; readonly path: string };

// value: one row of `divergences.md`: its section, what differs, the line asked when the section is the wire's and the
// row writes one, the path from the home when it is the files left's, what asked for it, the tests red on the
// oracle's answer, and the line of the file it stands on.
export type Divergence = {
    readonly asked: string;
    readonly by: string;
    readonly left: string;
    readonly line: number;
    readonly section: string;
    readonly subject: string;
    readonly tests: readonly Named[];
};

// value: one line of `untranslated.txt`: the Go test with no twin, the lot of the plan that owes it, and why.
export type Untranslated = Named & {
    readonly line: number;
    readonly owner: string;
    readonly reason: string;
};

const cells = 5;
const named = /^`(?<path>[^`]+)` › (?<name>.+)$/u;
const owedLine = /^(?<path>\S+)::(?<name>\S+) owed by (?<owner>[A-Z0-9-]+): (?<reason>.+)$/u;

function split(text: string): string[] {
    return text
        .trim()
        .replace(/^\|/u, '')
        .replace(/\|$/u, '')
        .split('|')
        .map((cell) => cell.trim());
}

function tests(cell: string): readonly Named[] | undefined {
    const found = cell.split('<br>').map((one) => named.exec(one.trim()));
    if (found.length === 0 || found.some((one) => one === null)) {
        return undefined;
    }
    return found.map((one) => ({ name: one?.groups?.name ?? '', path: one?.groups?.path ?? '' }));
}

// value: the line a row of the wire asks: the first text in backticks of its first cell that is a line with a call.
function asked(section: string, subject: string): string {
    if (section !== 'The wire') {
        return '';
    }
    const line = /`(?<line>\{"call":[^`]*\})`/u.exec(subject);
    return line?.groups?.line ?? '';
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
    const left =
        section === 'The files left' ? (/`(?<path>[^`]+)`/u.exec(subject)?.groups?.path ?? '') : '';
    return { asked: asked(section, subject), by, left, line, section, subject, tests: found };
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

// value: the lots of the plan, by `lots.txt`: one a line, its id before the colon.
export function lots(text: string): ReadonlySet<string> {
    return new Set(
        text
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => line.split(':')[0] ?? ''),
    );
}

function holds(root: string, path: string): string | undefined {
    const file = join(root, path);
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
}

// invariant: a test is held when its file exists in the repository and writes its name as the ledger gives it.
export function held(root: string, given: readonly Named[]): readonly string[] {
    return given.flatMap((one) => {
        const text = holds(root, one.path);
        if (text === undefined) {
            return [`${one.path} is no file of the repository`];
        }
        return text.includes(one.name) ? [] : [`${one.path} holds no test named \`${one.name}\``];
    });
}

// value: the path a line of `untranslated.txt` names for a file the oracle's engine leaves in its home and the port's
// does not yet: `differential::<path from the home>`, which the differential holds, never a file of the repository.
export const leftBy = 'differential';

// invariant: a line is owed when its file holds the Go test it names (`func <name>(`) or, for a file that is no Go,
// the name it gives in quotes, and the lot that owes it is a lot of the plan; a file left is the differential's to
// hold, which fails on one no engine leaves any more.
export function owed(
    root: string,
    lines: readonly Untranslated[],
    plan: ReadonlySet<string>,
): readonly string[] {
    return lines.flatMap((one) => {
        const text = holds(root, one.path) ?? '';
        const written = one.path.endsWith('.go') ? `func ${one.name}(` : `"${one.name}"`;
        const missing =
            one.path === leftBy || text.includes(written)
                ? []
                : [
                      `${one.path} holds no ${one.path.endsWith('.go') ? 'Go test' : 'line'} ${one.name}`,
                  ];
        const unplanned = plan.has(one.owner)
            ? []
            : [
                  `untranslated.txt:${String(one.line)}: ${one.name} is owed by ${one.owner}, which is no lot of the plan`,
              ];
        return [...missing, ...unplanned];
    });
}
