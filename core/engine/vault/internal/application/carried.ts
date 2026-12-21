import { marshal } from '../../../../kernel/call/json.ts';
import type { Unnamed } from '../../../../kernel/record/forgotten.ts';
import type { Move } from '../../../../kernel/record/record.ts';
import { grantee } from '../domain/book.ts';
import { bookKey, store } from './store.ts';

// value: one secret as a rekey reads it, its grants absent when the document holds none.
type Read = {
    readonly added: string;
    readonly granted: null | readonly string[];
    readonly kind: string;
    readonly name: string;
};

// value: the book as a rekey reads it, as Go's `json.Unmarshal` reads it into the stored document: a key it does not
// hold is empty, and a key of another type refuses the whole document.
type Stored = { readonly kind: string; readonly secrets: readonly Read[] };

const decoder = new TextDecoder();
const encoder = new TextEncoder();

function text(held: Readonly<Record<string, unknown>>, key: string): string | undefined {
    const value = held[key];
    if (value === undefined || value === null) {
        return '';
    }
    return typeof value === 'string' ? value : undefined;
}

function isRecord(held: unknown): held is Readonly<Record<string, unknown>> {
    return typeof held === 'object' && held !== null && !Array.isArray(held);
}

function granted(held: unknown): null | readonly string[] | undefined {
    if (held === undefined || held === null) {
        return null;
    }
    return Array.isArray(held) && held.every((one) => typeof one === 'string') ? held : undefined;
}

function secretOf(held: unknown): Read | undefined {
    if (!isRecord(held)) {
        return undefined;
    }
    const [name, kind, added] = [text(held, 'name'), text(held, 'kind'), text(held, 'added')];
    const grants = granted(held.granted);
    if (name === undefined || kind === undefined || added === undefined || grants === undefined) {
        return undefined;
    }
    return { name, kind, added, granted: grants };
}

function storedOf(document: Uint8Array): Stored | undefined {
    let parsed: unknown;
    try {
        parsed = JSON.parse(decoder.decode(document));
    } catch {
        return undefined;
    }
    if (!isRecord(parsed)) {
        return undefined;
    }
    const kind = text(parsed, 'kind');
    const listed: unknown = parsed.secrets ?? [];
    if (kind === undefined || !Array.isArray(listed)) {
        return undefined;
    }
    const secrets = listed.map(secretOf);
    return secrets.every((one) => one !== undefined) ? { kind, secrets } : undefined;
}

function moved(entry: Read, from: string, to: string): Read {
    const left = (entry.granted ?? []).filter((machine) => grantee(machine) !== from);
    return {
        ...entry,
        granted:
            entry.granted?.includes(from) === true && !left.some((one) => grantee(one) === to)
                ? [...left, to]
                : left,
    };
}

// invariant: a machine deleted loses every grant of the book, each secret keeping the grants of every other machine,
// so a machine made again under its id is granted nothing (FORGET-NAMED-DOCS); a book that grants it nothing, another
// row, and a document that cannot be read are left as they are.
export const unnamed: Unnamed = {
    row: (key, document, id) => {
        const book = key === bookKey ? storedOf(document) : undefined;
        if (
            book?.secrets.some(
                (entry) => entry.granted?.some((grant) => grantee(grant) === id) === true,
            ) !== true
        ) {
            return;
        }
        const secrets = book.secrets.map((entry) =>
            entry.granted?.some((grant) => grantee(grant) === id) === true
                ? { ...entry, granted: entry.granted.filter((machine) => grantee(machine) !== id) }
                : entry,
        );
        return encoder.encode(marshal({ kind: book.kind, secrets }));
    },
    store: store.name,
};

// invariant: a change of id carries bare grants only. Approval for a creation cannot move to another id.
export function carried(from: string, to: string): Move {
    return {
        row: (key, document) => {
            const book = key === bookKey ? storedOf(document) : undefined;
            if (
                book?.secrets.some(
                    (entry) => entry.granted?.some((grant) => grantee(grant) === from) === true,
                ) !== true
            ) {
                return [key, document, false];
            }
            const secrets = book.secrets.map((entry) =>
                entry.granted?.some((grant) => grantee(grant) === from) === true
                    ? moved(entry, from, to)
                    : entry,
            );
            return [key, encoder.encode(marshal({ kind: book.kind, secrets })), true];
        },
        store: store.name,
    };
}
