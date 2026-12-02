// value: one declaration of a Go surface as its `api.txt` writes it: a value (a constant, a function, a variable)
// with the literal it is written with, if any, or a type with the fields of its struct or the methods of its
// interface, none for any other type.
export type Declared =
    | { readonly kind: 'type'; readonly members: readonly string[]; readonly name: string }
    | { readonly kind: 'value'; readonly literal: number | string | undefined; readonly name: string };

const opened = /^type (?<name>\w+)(?:\[[^\]]*\])? (?:struct|interface) \{$/u;
const typed = /^type (?<name>\w+)(?:\[[^\]]*\])? /u;
const valued = /^(?:const|func|var) (?<name>\w+)(?:\[[^\]]*\])?[ (](?:.*= (?<literal>.+))?/u;
const listed = /^\t(?<name>\w+)(?:\[[^\]]*\])?\t+(?:(?:\w+\t+)?= (?<literal>.+))?/u;
const member = /^\t(?<name>\w+)[\t(]/u;

function literalOf(written: string | undefined): number | string | undefined {
    if (written === undefined) {
        return undefined;
    }
    if (/^"[^"]*"$/u.test(written)) {
        return written.slice(1, -1);
    }
    return /^\d+$/u.test(written) ? Number(written) : undefined;
}

// invariant: every declaration `api.txt` writes is read, in its order: a line it does not read is said, never skipped.
export function declarations(api: string): readonly Declared[] {
    const found: Declared[] = [];
    let group: 'type' | 'value' | undefined;
    let open: { readonly members: string[]; readonly name: string } | undefined;
    for (const line of api.split('\n')) {
        if (open !== undefined) {
            if (line === '}') {
                found.push({ kind: 'type', members: open.members, name: open.name });
                open = undefined;
            } else {
                const name = member.exec(line)?.groups?.name;
                if (name !== undefined) {
                    open.members.push(name);
                }
            }
            continue;
        }
        if (group !== undefined) {
            if (line === ')') {
                group = undefined;
                continue;
            }
            const one = listed.exec(line)?.groups;
            if (one?.name !== undefined) {
                found.push(
                    group === 'type'
                        ? { kind: 'type', members: [], name: one.name }
                        : { kind: 'value', literal: literalOf(one.literal), name: one.name },
                );
            }
            continue;
        }
        if (line === '' || /^api: \d+$/u.test(line)) {
            continue;
        }
        if (line === 'const (' || line === 'var (' || line === 'type (') {
            group = line === 'type (' ? 'type' : 'value';
            continue;
        }
        const struct = opened.exec(line)?.groups?.name;
        if (struct !== undefined) {
            open = { members: [], name: struct };
            continue;
        }
        const value = valued.exec(line)?.groups;
        if (value?.name !== undefined) {
            found.push({ kind: 'value', literal: literalOf(value.literal), name: value.name });
            continue;
        }
        const type = typed.exec(line)?.groups?.name;
        if (type === undefined) {
            throw new Error(`api.txt: a line no declaration reads: ${line}`);
        }
        found.push({ kind: 'type', members: [], name: type });
    }
    return found;
}

// value: a Go name in camelCase, as the port names an exported value or a field: its leading capitals lowered, the
// last of them kept when a word follows (`API` is `api`, `OSSpace` is `osSpace`, `ThisMac` is `thisMac`).
export function camel(name: string): string {
    const lead = /^[A-Z]+/u.exec(name)?.[0] ?? '';
    if (lead.length === name.length) {
        return name.toLowerCase();
    }
    const lowered = lead.length > 1 ? lead.slice(0, -1) : lead;
    return lowered.toLowerCase() + name.slice(lowered.length);
}

// value: one exported type of the port as its source writes it: its name, whether it is a class, and the fields it
// declares, each a `readonly` line of its body; a type that is no object declares none.
export type Written = {
    readonly members: readonly string[];
    readonly name: string;
    readonly runs: boolean;
};

const exported = /^export (?<what>type|class) (?<name>\w+)/u;
const field = /^ {4}readonly (?<name>\w+)\??:/u;

export function written(source: string): readonly Written[] {
    const found: Written[] = [];
    const lines = source.split('\n');
    for (const [at, line] of lines.entries()) {
        const head = exported.exec(line)?.groups;
        if (head?.name === undefined) {
            continue;
        }
        const members: string[] = [];
        const opens = line.endsWith('{') || line.endsWith('= {');
        for (const inside of opens ? lines.slice(at + 1) : []) {
            if (inside === '}' || inside === '};') {
                break;
            }
            const name = field.exec(inside)?.groups?.name;
            if (name !== undefined) {
                members.push(name);
            }
        }
        found.push({ members, name: head.name, runs: head.what === 'class' });
    }
    return found;
}

// value: the modules a source imports, by the path it writes.
export function imported(source: string): readonly string[] {
    return [...source.matchAll(/ from '(?<path>[^']+)';/gu)].map((one) => one.groups?.path ?? '');
}
