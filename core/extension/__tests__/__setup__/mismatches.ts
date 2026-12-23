import { camel, fieldOf, topLevel } from './surface.ts';
import type { Declared, Ported } from './surface.ts';

const numbered = /^(?:u?int\d*|float\d+)$/u;
const spelled: Readonly<Record<string, string>> = {
    bool: 'boolean',
    error: 'Error',
    'fs.FS': 'ReadonlyMap<string, Uint8Array>',
    'json.RawMessage': 'string',
    string: 'string',
    'time.Time': 'Date',
};

// invariant: a Go type is the type of the port by this map and no other: a number is a number, a list a readonly array,
// a raw document a text, a pointer the type it points to (the port says it may be left out elsewhere), and a name
// itself; a generic type is written with angle brackets.
function portType(go: string): string {
    const text = go.trim();
    if (Object.hasOwn(spelled, text)) {
        return spelled[text] ?? '';
    }
    if (numbered.test(text)) {
        return 'number';
    }
    if (text.startsWith('[]')) {
        return `readonly ${portType(text.slice(2))}[]`;
    }
    if (text.startsWith('*')) {
        return portType(text.slice(1));
    }
    const generic = /^(?<name>\w+)\[(?<of>.+)\]$/u.exec(text)?.groups;
    return generic === undefined ? text : `${generic.name ?? ''}<${portType(generic.of ?? '')}>`;
}

// value: a function type by what its two writings must share: how many parameters it takes, and whether it is
// asynchronous, which Go says by taking a `ctx` and the port by answering a promise.
type Signature = { readonly asynchronous: boolean; readonly parameters: number };

function parametersOf(
    text: string,
    from: number,
): { readonly end: number; readonly taken: string } {
    let depth = 0;
    for (let at = from; at < text.length; at += 1) {
        depth += text.charAt(at) === '(' ? 1 : text.charAt(at) === ')' ? -1 : 0;
        if (depth === 0) {
            return { end: at, taken: text.slice(from + 1, at) };
        }
    }
    return { end: text.length, taken: '' };
}

function counted(taken: string): number {
    return topLevel(`${taken},`.replaceAll(',', ';')).filter((one) => one.trim() !== '').length;
}

function uncommented(source: string): string {
    return source
        .split('\n')
        .filter((line) => !line.trim().startsWith('//'))
        .join('\n');
}

// value: the types a source names, each by its name and the text after its `=`, whitespace made one space.
function aliasesOf(sources: readonly string[]): ReadonlyMap<string, string> {
    return new Map(
        sources.flatMap((source) =>
            topLevel(`${uncommented(source)};`).flatMap(
                (statement): (readonly [string, string])[] => {
                    const named = /^\s*(?:export )?type (?<name>\w+) = (?<text>[\s\S]+)$/u.exec(
                        statement,
                    )?.groups;
                    return named?.name === undefined
                        ? []
                        : [[named.name, (named.text ?? '').replaceAll(/\s+/gu, ' ').trim()]];
                },
            ),
        ),
    );
}

// invariant: a type written as a name of the port is the type that name stands for, and `Name['key']` the type of that
// key of the document `Name` stands for, until one is written as itself.
function resolved(type: string, aliases: ReadonlyMap<string, string>): string {
    const indexed = /^(?<name>\w+)\['(?<key>\w+)'\]$/u.exec(type)?.groups;
    if (indexed?.name !== undefined) {
        const inner = (aliases.get(indexed.name) ?? '').replace(/^\{/u, '').replace(/\}$/u, '');
        const found = topLevel(`${inner};`)
            .flatMap(fieldOf)
            .find((one) => one.name === indexed.key);
        return found === undefined ? type : resolved(found.type, aliases);
    }
    const alias = /^\w+$/u.test(type) ? aliases.get(type) : undefined;
    return alias?.startsWith('(') === true ? alias : type;
}

function goSignature(go: string): Signature | undefined {
    if (!go.startsWith('func(')) {
        return undefined;
    }
    const { taken } = parametersOf(go, 'func'.length);
    return { asynchronous: taken.startsWith('ctx context.Context'), parameters: counted(taken) };
}

function portSignature(type: string): Signature | undefined {
    if (!type.startsWith('(')) {
        return undefined;
    }
    const { end, taken } = parametersOf(type, 0);
    const returned = type.slice(end + 1).trim();
    return { asynchronous: returned.startsWith('=> Promise<'), parameters: counted(taken) };
}

// invariant: each field of a struct of `api.txt` that the port writes has the type the map gives it, the same number of
// parameters and the same synchrony when it is a function, and may be left out when Go makes it a pointer.
export function mismatches(
    go: readonly Declared[],
    port: readonly Ported[],
    sources: readonly string[],
): readonly string[] {
    const aliases = aliasesOf(sources);
    return go.flatMap((one) => {
        const twin =
            one.kind === 'type' ? port.find((other) => other.name === one.name) : undefined;
        return one.kind !== 'type' || twin === undefined
            ? []
            : one.fields.flatMap((goField) => {
                  const given = twin.fields.find((other) => other.name === camel(goField.name));
                  if (given === undefined) {
                      return [];
                  }
                  const signature = goSignature(goField.type);
                  const same =
                      signature === undefined
                          ? portType(goField.type) === given.type
                          : JSON.stringify(signature) ===
                            JSON.stringify(portSignature(resolved(given.type, aliases)));
                  const pointer = goField.type.startsWith('*') && !given.optional;
                  const says = `${given.optional ? 'optional ' : ''}${given.type}`;
                  return same && !pointer
                      ? []
                      : [`${one.name}.${goField.name}: Go ${goField.type}, port ${says}`];
              });
    });
}
