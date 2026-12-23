import { filesOf, readOnce } from '../../__setup__/files.ts';
import type { Rule } from './rule.ts';
import { load } from './tree.ts';
import type { Run, Tree } from './tree.ts';

// value: one way to cross a rule: the id of the rule, the crossing in plain words as the oracle names it, the files the
// sound tree is changed by (none to delete one), and every line the rule says of it, in its order; and the run on the
// fake systems it hands the tree, none to say no run is handed, when it judges a case by another than the document's own.
export type Fixture = {
    readonly breaks: string;
    readonly effects?: null | Run;
    readonly patch: Readonly<Record<string, null | string>>;
    readonly rule: string;
    readonly says: readonly string[];
};

function isTree(given: Readonly<Record<string, string>> | Tree): given is Tree {
    return given.zones instanceof Map;
}

// value: what every rule says of a tree, by id, the rules that say nothing left out.
export function judged(
    rules: readonly Rule[],
    given: Readonly<Record<string, string>> | Tree,
): Readonly<Record<string, readonly string[]>> {
    const tree = isTree(given) ? given : load(filesOf(given));
    return Object.fromEntries(
        rules
            .map((rule) => [rule.id, rule.check(tree)] as const)
            .filter(([, says]) => says.length > 0),
    );
}

// value: one debt a rule is still owed, as the oracle's `baseline.txt` writes it: `<rule> <file> <count> <lot> <reason>`.
export type Debt = {
    readonly count: number;
    readonly file: string;
    readonly lot: string;
    readonly reason: string;
    readonly rule: string;
};

export function debtsOf(text: string): readonly Debt[] {
    return text
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => {
            const [rule = '', file = '', count = '', lot = '', ...reason] = line.split(' ');
            return { count: Number(count), file, lot, reason: reason.join(' '), rule };
        });
}

function counted(
    verdict: Readonly<Record<string, readonly string[]>>,
): ReadonlyMap<string, readonly string[]> {
    const words = new Map<string, readonly string[]>();
    for (const [rule, says] of Object.entries(verdict)) {
        for (const line of says) {
            const at = line.indexOf(': ');
            const key = `${rule} ${at === -1 ? '' : line.slice(0, at)}`;
            words.set(key, [...(words.get(key) ?? []), at === -1 ? line : line.slice(at + 2)]);
        }
    }
    return words;
}

// invariant: the debts only shrink: a crossing with no line is refused, a count above its line is refused, and a line
// whose count fell, or whose crossings are gone, is stale and refused until it is lowered or removed. What is refused
// says the words of its rule for every crossing, those a line owes among them, since a count does not tell which is new.
export function owed(
    verdict: Readonly<Record<string, readonly string[]>>,
    debts: readonly Debt[],
): readonly string[] {
    const crossed = counted(verdict);
    const kept = new Map<string, number>(
        debts.map((debt) => [`${debt.rule} ${debt.file}`, debt.count]),
    );
    const grown = [...crossed]
        .filter(([key, words]) => words.length > (kept.get(key) ?? 0))
        .map(
            ([key, words]) =>
                `${key}: ${String(words.length)} crossings, and the baseline owes ${String(kept.get(key) ?? 0)}: ${words.join('; ')}`,
        );
    const stale = [...kept]
        .filter(([key, count]) => (crossed.get(key)?.length ?? 0) < count)
        .map(
            ([key, count]) =>
                `${key}: the baseline owes ${String(count)}, and ${String(crossed.get(key)?.length ?? 0)} are left: its line is stale`,
        );
    return [...grown, ...stale];
}

// value: what the rule a fixture crosses says of the files given, changed by the fixture, read as the repository is.
export function said(
    rules: readonly Rule[],
    files: Readonly<Record<string, string>>,
    fixture: Fixture,
): readonly string[] {
    const changed: Record<string, string> = { ...files };
    for (const [path, content] of Object.entries(fixture.patch)) {
        if (content === null) {
            Reflect.deleteProperty(changed, path);
        } else {
            changed[path] = content;
        }
    }
    const rule = rules.find((candidate) => candidate.id === fixture.rule);
    const tree = load(readOnce(filesOf(changed)));
    const handed = fixture.effects === undefined ? tree : { ...tree, effects: fixture.effects };
    return rule === undefined ? [`${fixture.rule}: a fixture of no rule`] : rule.check(handed);
}
