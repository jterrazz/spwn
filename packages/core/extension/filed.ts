import { value, withValue } from '../kernel/confirmation/context.ts';
import type { Context } from '../kernel/confirmation/context.ts';
import { Key } from './key.ts';
import type { Prepared } from './key.ts';
import type { Machine } from './machine.ts';

// value: what a brick of the core hands a key that prepares its own plan beside the API, and what that key answers
// back, kept off the face: no extension prepares a plan, so none reads or writes any of it.

// value: the key the documents of a file and its record are held under in the context of a plan, which only the
// Machinefile puts.
const filed = Symbol('the documents of the file');

// value: the documents a plan of a file reads: every document the file gives, by its key, and the document the record
// of the file keeps for each key, by its key, none when the record is not read.
class Filed {
    readonly documents: ReadonlyMap<string, string>;
    readonly record: ReadonlyMap<string, string>;
    readonly origins: ReadonlyMap<string, string>;

    constructor(
        documents: ReadonlyMap<string, string>,
        record: ReadonlyMap<string, string>,
        origins: ReadonlyMap<string, string>,
    ) {
        this.documents = documents;
        this.origins = origins;
        this.record = record;
    }
}

// value: a context holding every document of a file, what its record keeps, and its origins, by key.
export function withDocuments(
    context: Context,
    documents: ReadonlyMap<string, string>,
    record: ReadonlyMap<string, string> = new Map(),
    origins: ReadonlyMap<string, string> = new Map(),
): Context {
    return withValue(context, filed, new Filed(documents, record, origins));
}

function filedOf(context: Context): Filed {
    const held = value(context, filed);
    return held instanceof Filed ? held : new Filed(new Map(), new Map(), new Map());
}

// value: every document of the file a key's plan is read in, by its key; none when the key is planned alone.
export function documentsOf(context: Context): ReadonlyMap<string, string> {
    return filedOf(context).documents;
}

// value: the document the record of the file keeps for each key, by its key; none when the key is planned alone.
export function recordOf(context: Context): ReadonlyMap<string, string> {
    return filedOf(context).record;
}

// value: the file of the chain that gives each key, by the key; none when the key is planned alone.
export function originsOf(context: Context): ReadonlyMap<string, string> {
    return filedOf(context).origins;
}

// value: the names a key and a plan carry what is kept under, off their declared fields, so no face reads them.
const keepsKey = Symbol('what the record of a key keeps');
const recordedKey = Symbol('the document the record of a plan keeps');

type Kept = (document: string) => readonly string[];

// invariant: only `keeps` writes under its name, and it writes the function it was handed there.
function isKept(held: unknown): held is Kept {
    return typeof held === 'function';
}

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
    const held: unknown = Reflect.get(key, keepsKey);
    return isKept(held) ? held : undefined;
}

// value: a copy of a plan that answers the document the record of the file keeps for its key once its plan ran.
export function recording(prepared: Prepared, recorded: string): Prepared {
    const copy: Prepared & { readonly [recordedKey]: string } = {
        ...prepared,
        [recordedKey]: recorded,
    };
    return copy;
}

// value: the document a plan answered for the record to keep; none keeps the wanted document.
export function recordedOf(prepared: Prepared): string | undefined {
    const recorded: unknown = Reflect.get(prepared, recordedKey);
    return typeof recorded === 'string' ? recorded : undefined;
}

// value: the name a key that carries out its own update is marked under, off its declared fields.
const updatesKey = Symbol('the update a key carries out itself');

// value: what a key that carries out its own steps answers for an update: one plan, its steps shown, digested and
// authorized as an apply's, its notices said, its act carrying them out.
type Updates = (context: Context, machine: Machine) => Promise<Prepared>;

function isUpdates(held: unknown): held is Updates {
    return typeof held === 'function';
}

// invariant: a key that moves what it installed through its own act is a key that prepares its own plan: `machinefile
// update` asks it for one plan (`updatesOf`) in place of `Key.update`, whose steps the core would run one by one, and
// hands that plan's act the one authorization of the update. The key answered is a copy of the one given, which is
// left as it was.
export function moving(key: Key, updates: Updates): Key {
    if (key.prepare === undefined) {
        throw new TypeError(`moving: the key ${key.name} does not prepare its own plan`);
    }
    return Object.assign(new Key(key), { [updatesKey]: updates });
}

// value: the update a key carries out itself; none for a key that moves nothing, or moves by `Key.update`.
export function updatesOf(key: Key): undefined | Updates {
    const held: unknown = Reflect.get(key, updatesKey);
    return isUpdates(held) ? held : undefined;
}

// value: the name a key read leaf by leaf over the chain of a file is marked under, off its declared fields.
const leavesKey = Symbol('a key read leaf by leaf over the chain');

// invariant: a copy of a key whose map the chain of a file resolves leaf by leaf, the nearest file giving each leaf.
export function byLeaf(key: Key): Key {
    return Object.assign(new Key(key), { [leavesKey]: true });
}

// value: whether the chain of a file resolves a key leaf by leaf, not whole from the nearest file that writes it.
export function leafed(key: Key): boolean {
    return Reflect.get(key, leavesKey) === true;
}

// value: a context in which a line of a file this build cannot read is left unread, as a listing reads a file whose
// plan a person would be refused.
const leftUnread = Symbol('a line that cannot be read is left');

export function leavingUnread(context: Context): Context {
    return withValue(context, leftUnread, true);
}

export function leavesUnread(context: Context): boolean {
    return value(context, leftUnread) === true;
}

// value: a context in which a file is planned only to say whether the machine differs from it, as a listing reads it.
const onlyCompared = Symbol('a plan read only to compare');

export function comparing(context: Context): Context {
    return withValue(context, onlyCompared, true);
}

export function compares(context: Context): boolean {
    return value(context, onlyCompared) === true;
}

// value: a context in which a file is planned to validate it, before any machine is made from it: what no machine made
// from it could have is refused there, where a plan of a machine only says it.
const validated = Symbol('a plan read to validate the file');

export function validating(context: Context): Context {
    return withValue(context, validated, true);
}

export function validates(context: Context): boolean {
    return value(context, validated) === true;
}

// value: the name a key is marked under with what the rest of its file says of it, off its declared fields.
const stopsKey = Symbol('why the rest of the file stops a key');

// value: why the documents of a file stop a key the file holds, in the words its plan says; none when they do not. A
// stopped key runs no step, and nothing of it is taken back.
type Stops = (documents: ReadonlyMap<string, string>) => string | undefined;

function isStops(held: unknown): held is Stops {
    return typeof held === 'function';
}

// invariant: a key stopped by its file is asked nothing and moves nothing, and its record stays as it was.
export function stoppable(key: Key, stops: Stops): Key {
    return Object.assign(new Key(key), { [stopsKey]: stops });
}

export function stopOf(key: Key, documents: ReadonlyMap<string, string>): string | undefined {
    const held: unknown = Reflect.get(key, stopsKey);
    return isStops(held) ? held(documents) : undefined;
}

// value: the name a key whose absence means none is marked under, off its declared fields.
const standsKey = Symbol('a key whose absence means none');

// invariant: a key that stands is read in every plan of an apply, held by the file or not, before every other key: a
// line that left the file takes back what it gave at the next ordinary apply, with no `--remove`.
export function standing(key: Key): Key {
    if (key.prepare === undefined) {
        throw new TypeError(`standing: the key ${key.name} does not prepare its own plan`);
    }
    return Object.assign(new Key(key), { [standsKey]: true });
}

export function stands(key: Key): boolean {
    return Reflect.get(key, standsKey) === true;
}

// value: the name a plan carried after every other key is marked under.
const atEndKey = Symbol('a plan carried after every other key');

// invariant: a plan at its end gives something: it is shown in its place, and carried out only once every other key
// went well, so a half-failed apply gives nothing.
export function atEnd(prepared: Prepared): Prepared {
    const copy: Prepared & { readonly [atEndKey]: true } = { ...prepared, [atEndKey]: true };
    return copy;
}

export function isAtEnd(prepared: Prepared): boolean {
    return Reflect.get(prepared, atEndKey) === true;
}

// value: a context in which the plan of a digest is carried out, which an act keeps beside what it writes.
const plannedAs = Symbol('the digest of the plan carried out');

export function underPlan(context: Context, digest: string): Context {
    return withValue(context, plannedAs, digest);
}

// value: the digest of the plan that is carried out; empty when none is.
export function planOf(context: Context): string {
    const digest = value(context, plannedAs);
    return typeof digest === 'string' ? digest : '';
}
