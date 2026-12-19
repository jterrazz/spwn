// value: one field of a struct, by its name and the type its source writes, the tags of a Go field left out.
export type Typed = { readonly name: string; readonly type: string };

// value: one declaration of a Go surface as its `api.txt` writes it: a value (a constant, a function, a variable)
// with the literal it is written with, if any, or a type with the fields of its struct or the methods of its
// interface, none for any other type.
export type Declared =
    | {
          readonly fields: readonly Typed[];
          readonly kind: 'type';
          readonly members: readonly string[];
          readonly name: string;
      }
    | {
          readonly kind: 'value';
          readonly literal: number | string | undefined;
          readonly name: string;
      };

const opened = /^type (?<name>\w+)(?:\[[^\]]*\])? (?:struct|interface) \{$/u;
const typed = /^type (?<name>\w+)(?:\[[^\]]*\])? /u;
const valued = /^(?:const|func|var) (?<name>\w+)(?:\[[^\]]*\])?[ (](?:.*= (?<literal>.+))?/u;
const listed = /^\t(?<name>\w+)(?:\[[^\]]*\])?\t+(?:(?:\w+\t+)?= (?<literal>.+))?/u;
const member = /^\t(?<name>\w+)[\t(]/u;
const typedMember = /^\t(?<name>\w+)\t+(?<type>[^\t`][^`]*?)\s*(?:`[^`]*`)?$/u;

function literalOf(said: string | undefined): number | string | undefined {
    if (said !== undefined && /^"[^"]*"$/u.test(said)) {
        return said.slice(1, -1);
    }
    return said !== undefined && /^\d+$/u.test(said) ? Number(said) : undefined;
}

// value: the blocks of `api.txt`, each a declaration with the lines inside its braces or its parentheses.
function blocks(api: string): readonly (readonly string[])[] {
    const found: string[][] = [];
    let open: string[] | undefined;
    for (const line of api.split('\n')) {
        if (open === undefined) {
            open = [line];
        } else {
            open.push(line);
        }
        if (!line.endsWith('{') && !line.endsWith('(')) {
            const closes = open.length === 1 || line === '}' || line === ')';
            if (closes) {
                found.push(open);
                open = undefined;
            }
        }
    }
    return found.filter((one) => one[0] !== '' && !/^api: \d+$/u.test(one[0] ?? ''));
}

function grouped(lines: readonly string[]): readonly Declared[] {
    const isType = lines[0] === 'type (';
    return lines.slice(1, -1).flatMap((line): Declared[] => {
        const one = listed.exec(line)?.groups;
        if (one?.name === undefined) {
            return [];
        }
        return isType
            ? [{ fields: [], kind: 'type', members: [], name: one.name }]
            : [{ kind: 'value', literal: literalOf(one.literal), name: one.name }];
    });
}

function single(lines: readonly string[]): Declared {
    const [head = ''] = lines;
    const struct = opened.exec(head)?.groups?.name;
    if (struct !== undefined) {
        const members = lines.slice(1, -1).flatMap((line) => member.exec(line)?.groups?.name ?? []);
        const fields = lines.slice(1, -1).flatMap((line): Typed[] => {
            const one = typedMember.exec(line)?.groups;
            return one?.name === undefined ? [] : [{ name: one.name, type: one.type ?? '' }];
        });
        return { fields, kind: 'type', members, name: struct };
    }
    const value = valued.exec(head)?.groups;
    if (value?.name !== undefined) {
        return { kind: 'value', literal: literalOf(value.literal), name: value.name };
    }
    const type = typed.exec(head)?.groups?.name;
    if (type === undefined) {
        throw new Error(`api.txt: a line no declaration reads: ${head}`);
    }
    return { fields: [], kind: 'type', members: [], name: type };
}

// invariant: every declaration `api.txt` writes is read, in its order: a line it does not read is said, never skipped.
export function declarations(api: string): readonly Declared[] {
    return blocks(api).flatMap((lines) =>
        ['const (', 'type (', 'var ('].includes(lines[0] ?? '') ? grouped(lines) : [single(lines)],
    );
}

// value: a Go name in camelCase, as the port names an exported value or a field: its leading capitals lowered, the
// last of them kept when a word follows (`API` is `api`, `OSSpace` is `osSpace`, `ThisMac` is `thisMac`).
// value: the names `renamed.txt` gives, one `<Go name> <port name>` a line: the only place a rename is written. A line
// of another shape is refused, never skipped.
export function renamesOf(text: string): ReadonlyMap<string, string> {
    return new Map(
        text
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => {
                const words = /^(?<go>[A-Z]\w*) (?<port>[a-z]\w*)$/u.exec(line)?.groups;
                if (words?.go === undefined || words.port === undefined) {
                    throw new Error(`renamed.txt: \`${line}\` is no \`<Go name> <port name>\``);
                }
                return [words.go, words.port] as const;
            }),
    );
}

export function camel(name: string): string {
    const lead = /^[A-Z]+/u.exec(name)?.[0] ?? '';
    if (lead.length === name.length) {
        return name.toLowerCase();
    }
    const lowered = lead.length > 1 ? lead.slice(0, -1) : lead;
    return lowered.toLowerCase() + name.slice(lowered.length);
}

// value: one exported type of the port as its source writes it: its name, whether it is a class, and the fields it
// declares, each a `readonly` line of its body; a type that is no object, or that is given from the kernel, has none.
export type Ported = {
    readonly fields: readonly Written[];
    readonly members: readonly string[];
    readonly name: string;
    readonly runs: boolean;
};

// value: one field of the port as its source writes it: whether it may be left out, `?` or `| undefined`, and its type
// with that `| undefined` and the parentheses around it taken off.
export type Written = {
    readonly name: string;
    readonly optional: boolean;
    readonly type: string;
};

const exported = /^export (?<what>type|class) (?<name>\w+)/u;
const field = /^ {4}readonly (?<name>\w+)\??:/u;
const given = /^export type \{(?<names>[^}]*)\} from/gmu;

// invariant: a text is split at each `;` that is no part of a bracket, `=>` not being one.
export function topLevel(text: string): readonly string[] {
    const found: string[] = [];
    let depth = 0;
    let from = 0;
    for (let at = 0; at < text.length; at += 1) {
        const character = text.charAt(at);
        if (text.startsWith('=>', at)) {
            at += 1;
        } else if ('([{<'.includes(character)) {
            depth += 1;
        } else if (')]}>'.includes(character)) {
            depth -= 1;
        } else if (character === ';' && depth === 0) {
            found.push(text.slice(from, at));
            from = at + 1;
        }
    }
    return found;
}

function unwrapped(type: string): string {
    if (!type.startsWith('(') || !type.endsWith(')')) {
        return type;
    }
    let depth = 0;
    for (let at = 0; at < type.length; at += 1) {
        depth += type.charAt(at) === '(' ? 1 : type.charAt(at) === ')' ? -1 : 0;
        if (depth === 0 && at < type.length - 1) {
            return type;
        }
    }
    return type.slice(1, -1);
}

export function fieldOf(source: string): readonly Written[] {
    const one = /^\s*readonly (?<name>\w+)(?<mark>\?)?: (?<type>[\s\S]+)$/u.exec(source)?.groups;
    if (one?.name === undefined) {
        return [];
    }
    const text = (one.type ?? '').replaceAll(/\s+/gu, ' ').trim();
    const open = text.endsWith(' | undefined');
    const type = unwrapped(open ? text.slice(0, -' | undefined'.length) : text);
    return [{ name: one.name, optional: one.mark === '?' || open, type }];
}

function body(lines: readonly string[], from: number): readonly string[] {
    const end = lines.findIndex((line, at) => at > from && (line === '}' || line === '};'));
    return lines.slice(from + 1, end);
}

export function ported(source: string): readonly Ported[] {
    const lines = source.split('\n');
    const declared = lines.flatMap((line, at): Ported[] => {
        const head = exported.exec(line)?.groups;
        if (head?.name === undefined) {
            return [];
        }
        const inside = line.endsWith('{') ? body(lines, at) : [];
        const members = inside.flatMap((one) => field.exec(one)?.groups?.name ?? []);
        const fields = topLevel(
            inside.filter((one) => !one.trim().startsWith('//')).join(' '),
        ).flatMap(fieldOf);
        return [{ fields, members, name: head.name, runs: head.what === 'class' }];
    });
    const handed = [...source.matchAll(given)].flatMap((one) =>
        (one.groups?.names ?? '').split(',').map((name) => name.trim()),
    );
    return [
        ...declared,
        ...handed
            .filter((name) => name !== '')
            .map((name) => ({ fields: [], members: [], name, runs: false })),
    ];
}

// value: the modules a source imports or gives again, by the path it writes.
export function imported(source: string): readonly string[] {
    return [...source.matchAll(/ from '(?<path>[^']+)';/gu)].map((one) => one.groups?.path ?? '');
}
