import type { Family, Report, Rule } from '../../contract/rule.ts';

const identifier = /^(?<letter>[A-Z])-(?<number>\d{2})$/u;

function sorry(error: string): never {
    throw new Error(error);
}

// invariant: every family has one capital letter of its own and a name, so a letter that names two is refused.
function lettered(families: readonly Family[]): ReadonlyMap<string, number> {
    const letters = new Map<string, number>();
    for (const [at, family] of families.entries()) {
        if (!/^[A-Z]$/u.test(family.letter) || family.name === '') {
            sorry(`the family ${JSON.stringify(family.letter)} is no capital letter with a name`);
        }
        if (letters.has(family.letter)) {
            sorry(`the letter ${family.letter} names two families`);
        }
        letters.set(family.letter, at);
    }
    return letters;
}

// invariant: a catalogue is sound when every family has one letter of its own, every rule an id of a declared family
// and a name no other rule has, and the rules come family by family, in the order of the families, each family by its
// numbers. A number is never taken twice. A catalogue that is not sound throws the sentence that says why.
export function sound<T>(families: readonly Family[], rules: readonly Rule<T>[]): void {
    const letters = lettered(families);
    const names = new Map<string, string>();
    let last = -1;
    let lastNumber = 0;
    for (const rule of rules) {
        const [family, number] = placed(letters, rule);
        const taken = names.get(rule.name);
        if (rule.name === '' || rule.protects === '') {
            sorry(`${rule.id}: a rule says its name, what it protects, and has its check`);
        }
        if (taken !== undefined) {
            sorry(`${rule.id}: its name is the name of ${taken}`);
        }
        names.set(rule.name, rule.id);
        if (family < last || (family === last && number <= lastNumber)) {
            sorry(`${rule.id}: the rules come family by family, each by its numbers`);
        }
        last = family;
        lastNumber = number;
    }
}

// value: where a rule stands: the place of its family among the families and its number in it, or the sentence of the id
// that places it nowhere.
function placed<T>(
    letters: ReadonlyMap<string, number>,
    rule: Rule<T>,
): readonly [family: number, number: number] {
    const groups = identifier.exec(rule.id)?.groups;
    const letter = groups?.letter;
    const number = groups?.number;
    if (letter === undefined || number === undefined) {
        return sorry(
            `${JSON.stringify(rule.id)}: an id is the letter of a family, a dash and two digits`,
        );
    }
    const family = letters.get(letter);
    if (family === undefined) {
        return sorry(`${rule.id}: no family has the letter ${letter}`);
    }
    return [family, Number(number)];
}

// value: what each rule says of a tree, by its id.
export function judge<T>(
    rules: readonly Rule<T>[],
    tree: T,
): ReadonlyMap<string, readonly string[]> {
    return new Map(rules.map((rule) => [rule.id, rule.check(tree)]));
}

// value: the catalogue as a reader meets it: a heading per family that has a rule, then one line per rule, its id,
// its name, how many fixtures prove it bites, and what it protects.
export function page<T>(
    families: readonly Family[],
    rules: readonly Rule<T>[],
    fixtures: Readonly<Record<string, number>>,
): string {
    let text = '';
    for (const family of families) {
        const held = rules.filter((rule) => rule.id.startsWith(`${family.letter}-`));
        if (held.length > 0) {
            text += `\n### ${family.letter} · ${family.name}\n\n`;
            for (const rule of held) {
                text += `- **${rule.id} ${rule.name}** (${String(fixtures[rule.id] ?? 0)} fixtures): ${rule.protects}.\n`;
            }
        }
    }
    return text;
}

const opening = /^-- (?<breaks>.+) --$/u;

// invariant: the reports of a rule are written as one text: each opens with its crossing between two dashes on a line
// of its own, `-- <breaks> --`, then holds its report, one line each, so that reading what was written answers the
// same reports, line for line.
export function written(reports: readonly Report[]): string {
    return reports
        .map(
            (report) =>
                `-- ${report.breaks} --\n${report.says.map((line) => `${line}\n`).join('')}`,
        )
        .join('');
}

export function read(text: string): readonly Report[] {
    const reports: { breaks: string; says: string[] }[] = [];
    if (text === '') {
        return reports;
    }
    for (const [at, line] of text.replace(/\n$/u, '').split('\n').entries()) {
        const breaks = opening.exec(line)?.groups?.breaks;
        if (breaks === undefined) {
            const last = reports.at(-1);
            if (last === undefined) {
                sorry(`line ${String(at + 1)}: a report opens with \`-- <breaks> --\``);
            }
            last.says.push(line);
        } else {
            reports.push({ breaks, says: [] });
        }
    }
    return reports;
}
