import { value, withValue } from '../kernel/confirmation/context.ts';
import type { Context } from '../kernel/confirmation/context.ts';
import { Key } from './key.ts';
import type { Prepared } from './key.ts';

// value: what a brick of the core hands a key that prepares its own plan beside the API, and what that key answers
// back, kept off the face (plan amendment 188): no extension prepares a plan, so none reads or writes any of it.

// value: the key the documents of a file and its record are held under in the context of a plan, which only the
// Machinefile puts.
const filed = Symbol('the documents of the file');

// value: the documents a plan of a file reads: every document the file gives, by its key, and the document the record
// of the file keeps for each key, by its key, none when the record is not read.
type Filed = {
    readonly documents: ReadonlyMap<string, string>;
    readonly record: ReadonlyMap<string, string>;
};

const none: Filed = { documents: new Map(), record: new Map() };

// value: the context of a plan of a key that prepares its own plan, holding every document of the file the plan
// reads, by its key, the key's own included, and what the record of the file keeps for each key.
export function withDocuments(
    context: Context,
    documents: ReadonlyMap<string, string>,
    record: ReadonlyMap<string, string> = new Map(),
): Context {
    const held: Filed = { documents, record };
    return withValue(context, filed, held);
}

function filedOf(context: Context): Filed {
    const held = value(context, filed);
    return typeof held === 'object' && held !== null ? (held as Filed) : none;
}

// value: every document of the file a key's plan is read in, by its key; none when the key is planned alone.
export function documentsOf(context: Context): ReadonlyMap<string, string> {
    return filedOf(context).documents;
}

// value: the document the record of the file keeps for each key, by its key; none when the key is planned alone.
export function recordOf(context: Context): ReadonlyMap<string, string> {
    return filedOf(context).record;
}

// value: the names a key and a plan carry what is kept under, off their declared fields, so no face reads them.
const keepsKey = Symbol('what the record of a key keeps');
const recordedKey = Symbol('the document the record of a plan keeps');

type Kept = (document: string) => readonly string[];

// invariant: a key that keeps is a key that prepares its own plan: its record keeps the document its plan answers
// (`recording`), and `kept` names the items of that document, which a removal is bounded by in place of `items`. The
// key answered is a copy of the one given, which is left as it was.
export function keeps(key: Key, kept: Kept): Key {
    if (key.prepare === undefined) {
        throw new TypeError(`keeps: the key ${key.name} does not prepare its own plan`);
    }
    return Object.assign(new Key(key), { [keepsKey]: kept });
}

// value: the items of a document the record keeps for a key that keeps; none for a key that reads its record by
// `items`.
export function keptOf(key: Key): Kept | undefined {
    const kept: unknown = Reflect.get(key, keepsKey);
    return typeof kept === 'function' ? (kept as Kept) : undefined;
}

// value: a copy of a plan that answers the document the record of the file keeps for its key once its plan ran.
export function recording(prepared: Prepared, recorded: string): Prepared {
    return Object.assign({ ...prepared }, { [recordedKey]: recorded });
}

// value: the document a plan answered for the record to keep; none keeps the wanted document.
export function recordedOf(prepared: Prepared): string | undefined {
    const recorded: unknown = Reflect.get(prepared, recordedKey);
    return typeof recorded === 'string' ? recorded : undefined;
}
