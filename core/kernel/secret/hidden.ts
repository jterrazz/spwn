// value: what another device reads in place of the name of a secret of this Mac, and of the machine approved for it.
export const hidden = 'a secret, named only on its own Mac';

const naming = ['output', 'target'] as const;

type Fields = Readonly<Record<string, unknown>>;

function isPlain(value: unknown): value is Fields {
    return (
        typeof value === 'object' &&
        value !== null &&
        [Object.prototype, null].includes(Reflect.getPrototypeOf(value))
    );
}

function line(fields: Fields, calls: ReadonlySet<string>): Fields {
    if (typeof fields.call !== 'string' || !calls.has(fields.call)) {
        return fields;
    }
    const named = naming.filter((name) => fields[name] !== undefined);
    return { ...fields, ...Object.fromEntries(named.map((name) => [name, hidden])) };
}

// invariant: a document handed to another device keeps every line of an act, with its time and how it ended; a line of
// a call that names a secret says so in place of the names, wherever the document holds it, so what is hidden is seen
// to be. The document given is left as it was.
export function withoutSecrets(document: unknown, calls: ReadonlySet<string>): unknown {
    if (Array.isArray(document)) {
        return document.map((one) => withoutSecrets(one, calls));
    }
    if (!isPlain(document)) {
        return document;
    }
    const fields = Object.entries(document).map(([name, held]): [string, unknown] => [
        name,
        withoutSecrets(held, calls),
    ]);
    return line(Object.fromEntries(fields), calls);
}
