const lot = /^S\d-\d+[a-z]?$/u;

function file(line: string): string {
    return line.split(':', 1)[0] ?? '';
}

// value: what a repository still owes a rule, by the rule and the file: how many crossings of it the file keeps, each
// a line of the baseline.
export class Debts {
    readonly #owed: ReadonlyMap<string, number>;

    constructor(debts: ReadonlyMap<string, number>) {
        this.#owed = debts;
    }

    get size(): number {
        return this.#owed.size;
    }

    // value: what a rule says once its debts are held: the findings of the files that owe it nothing or more than they
    // owe, and a line of the baseline that is no longer true.
    settle(id: string, said: readonly string[]): readonly string[] {
        const crossings = new Map<string, number>();
        for (const line of said) {
            crossings.set(file(line), (crossings.get(file(line)) ?? 0) + 1);
        }
        const kept = said.filter((line) => {
            const owes = this.#owed.get(`${id} ${file(line)}`);
            return owes === undefined || (crossings.get(file(line)) ?? 0) > owes;
        });
        const stale: string[] = [];
        for (const [key, owes] of this.#owed) {
            const [rule = '', held = ''] = key.split(' ');
            const remains = crossings.get(held) ?? 0;
            if (rule === id && remains === 0) {
                stale.push(
                    `baseline.txt: ${id} ${held} owes ${String(owes)} and none remains: delete the line`,
                );
            } else if (rule === id && remains < owes) {
                stale.push(
                    `baseline.txt: ${id} ${held} owes ${String(owes)} and ${String(remains)} remains: write ${String(remains)}`,
                );
            }
        }
        return [...kept, ...stale.toSorted()];
    }

    // value: whether the baseline owes a rule the crossings a file makes of it: a file that crosses it more than its
    // line says owes nothing.
    holds(id: string, held: string, said: number): boolean {
        const owes = this.#owed.get(`${id} ${held}`);
        return owes !== undefined && said <= owes;
    }
}

// invariant: a debt is one line, `<rule> <file> <count> <lot> <reason>`, naming the lot that owes its repayment and why
// it is owed; the baseline only shrinks: a file that crosses a rule more than its line says owes nothing to it, and a
// line that says more than the file crosses is itself refused.
export function owed(baseline: string): Debts {
    const debts = new Map<string, number>();
    for (const [at, line] of baseline.split('\n').entries()) {
        const parts = line.split(/\s+/u).filter((word) => word !== '');
        if (line !== '') {
            const where = `line ${String(at + 1)}`;
            const [rule = '', held = '', count = '', owner = ''] = parts;
            if (parts.length < 5) {
                throw new Error(`${where}: a debt is \`<rule> <file> <count> <lot> <reason>\``);
            }
            if (!/^\d+$/u.test(count) || Number(count) < 1) {
                throw new Error(`${where}: the count of a debt is a number above zero`);
            }
            if (!lot.test(owner)) {
                throw new Error(`${where}: the owner of a debt is a lot, as \`S4-09\``);
            }
            if (debts.has(`${rule} ${held}`)) {
                throw new Error(`${where}: the debt of ${rule} in ${held} is written twice`);
            }
            debts.set(`${rule} ${held}`, Number(count));
        }
    }
    return new Debts(debts);
}
