import { plain } from '@spwn/core/kernel/schema/schema';
import type { Plain } from '@spwn/core/kernel/schema/schema';

import type { Kind } from './kind.ts';
import { named } from './name.ts';

// value: one file of a source, found by its kind and its name: `<folder>/<base>.yaml`, or, for a plugin written as its own
// folder, its manifest inside it, `plugins/<base>/plugin.yaml` (`inside`).
export type Entry = { readonly base: string; readonly kind: Kind; readonly inside?: boolean };

// value: an entry as a read of its source tells it: its own sentence and name, the names it gives, what is wrong with it, and whether its
// file could not be read at all, when it says neither.
export type ListedEntry = Entry & {
    readonly faults: readonly string[];
    readonly names: readonly string[];
    readonly summary: string;
    readonly title: string;
    readonly unread?: true;
};

export function fileOf(entry: Entry): string {
    return entry.inside === true
        ? `${entry.kind.folder}/${entry.base}/${manifestOf(entry.kind)}`
        : `${entry.kind.folder}/${entry.base}.yaml`;
}

// value: the kind whose entry may be a folder holding its manifest, and the folders that folder holds beside
// it: what it places (`files/`), what runs (`scripts/`) and the programs it puts on a machine (`bin/`).
export const foldered = 'plugin';
export const besideManifest: readonly string[] = ['bin', 'files', 'scripts'];

// value: the manifest of an entry written as its own folder: `plugin.yaml` for a plugin.
export function manifestOf(kind: Kind): string {
    return `${kind.word}.yaml`;
}

// value: what is wrong in a source, said of one file.
// `refused` is why the folder of a kind could not be read, none for any other fault.
export type Fault = {
    readonly file: string;
    readonly refused?: Error;
    readonly says: string;
};

export function said(fault: Fault): string {
    return `${fault.file}: ${fault.says}`;
}

// value: the name a change that was cut gives the second of two texts it left (apps/engine/crossed.ts).
const beside = /^(?<file>.+\.yaml)\.kept-[\da-f]{8}\.txt$/u;

// value: what a text kept beside a file is, and what to do with it; none for any other name.
export function keptBeside(name: string): string | undefined {
    const file = beside.exec(name)?.groups?.file;
    return file === undefined
        ? undefined
        : `a text Spwn kept when a change to \`${file}\` was cut short, which nothing uses: read it, keep what you want of it in \`${file}\`, then you may delete it`;
}

// value: the keys under which a file of the Library names another, each a name or a list of names.
const naming = ['extends', 'image', 'packs', 'plugins', 'requires', 'template', 'templates'];

// value: the key whose items may be a map that holds the name beside its manager and version.
const pinning = 'plugins';

function isKeyed(document: Plain): document is ReadonlyMap<string, Plain> {
    return document instanceof Map;
}

// invariant: a file of the Library is one YAML document of keys, read by the kernel's reader of every file of the
// program, as go-yaml decodes one into a map of text keys: a file that holds nothing is a document of no key, and a
// list or a text is no document of keys.
export function documentOf(raw: Uint8Array): ReadonlyMap<string, Plain> {
    const document = plain(raw);
    if (document === null) {
        return new Map();
    }
    if (!isKeyed(document)) {
        throw new TypeError(
            `the document is ${Array.isArray(document) ? 'a list' : 'a value'}, not a map of keys`,
        );
    }
    return document;
}

function words(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// invariant: a file says its kind at its head, the one of its folder, with no `name:` and no `format:`, and every name
// it gives is a name of the Library.
export function judged(
    kind: Kind,
    raw: Uint8Array,
): Pick<ListedEntry, 'faults' | 'names' | 'summary' | 'title'> {
    let document: ReadonlyMap<string, Plain>;
    try {
        document = documentOf(raw);
    } catch (error) {
        return { faults: [`it is no YAML: ${words(error)}`], names: [], summary: '', title: '' };
    }
    const says: string[] = [];
    const kept = document.get('kind');
    const written = typeof kept === 'string' ? kept : '';
    if (written === '') {
        says.push(`it has no \`kind\`: a file of ${kind.folder} opens with \`kind: ${kind.word}\``);
    } else if (written !== kind.word) {
        says.push(
            `it says \`kind: ${written}\`, and a file of ${kind.folder} says \`kind: ${kind.word}\``,
        );
    }
    if (document.has('name')) {
        says.push(
            '`name` is no key of a file of the Library: it is named by its file, so remove the line',
        );
    }
    if (document.has('format')) {
        says.push(
            '`format` is no key of a file of the Library: a file says its kind and no number, so remove the line',
        );
    }
    const names = namesOf(document);
    for (const reference of names) {
        try {
            named(reference);
        } catch {
            says.push(
                `names \`${reference}\`, which is no name of the Library: a bare name for a file of yours, \`'@spwn/<name>'\` for one that ships, \`'@<source>/<name>'\` for a shared one`,
            );
        }
    }
    const [value, title] = [document.get('summary'), document.get('title')];
    return {
        faults: says,
        names,
        summary: typeof value === 'string' ? value : '',
        title: typeof title === 'string' ? title.trim() : '',
    };
}

// value: every name a file gives another, in the order its keys are listed, each as it is written.
export function references(raw: Uint8Array): readonly string[] {
    let document: ReadonlyMap<string, Plain>;
    try {
        document = documentOf(raw);
    } catch {
        return [];
    }
    return namesOf(document);
}

function namesOf(document: ReadonlyMap<string, Plain>): readonly string[] {
    const names: string[] = [];
    for (const key of naming) {
        const value = document.get(key);
        if (typeof value === 'string') {
            names.push(value);
        } else if (Array.isArray(value)) {
            for (const item of value as readonly Plain[]) {
                const name = key === pinning ? (under(item, 'name') ?? item) : item;
                if (typeof name === 'string') {
                    names.push(name);
                }
            }
        }
    }
    return names;
}

// value: a value of a file as JSON takes it: a map by its keys, a whole number as a number.
function jsonOf(_key: string, value: unknown): unknown {
    if (value instanceof Map) {
        return Object.fromEntries(value);
    }
    return typeof value === 'bigint' ? Number(value) : value;
}

// value: a text as it would read without the names given, which its other faults do not hang on.
export function withoutNames(raw: Uint8Array, gone: ReadonlySet<string>): Uint8Array {
    const isKept = (item: Plain): boolean => {
        const name = under(item, 'name') ?? item;
        return typeof name !== 'string' || !gone.has(name);
    };
    const kept = [...documentOf(raw)].flatMap(([key, value]): (readonly [string, Plain])[] => {
        if (!naming.includes(key)) {
            return [[key, value]];
        }
        if (Array.isArray(value)) {
            const items = (value as readonly Plain[]).filter(isKept);
            return items.length === 0 ? [] : [[key, items]];
        }
        return isKept(value) ? [[key, value]] : [];
    });
    return new TextEncoder().encode(JSON.stringify(new Map(kept), jsonOf));
}

function under(value: Plain | undefined, key: string): Plain | undefined {
    return value instanceof Map ? (value as ReadonlyMap<string, Plain>).get(key) : undefined;
}

// invariant: a script that takes back what an install did is kept for the plugins that ship inside Spwn, whose files are
// signed with the app, so a file of any other source that names one is at fault.
export function takesBack(kind: Kind, raw: Uint8Array): boolean {
    let document: Plain;
    try {
        document = documentOf(raw);
    } catch {
        return false;
    }
    const scripts = under(under(under(document, 'app'), 'install'), 'script');
    return (
        kind.word === foldered &&
        Array.isArray(scripts) &&
        (scripts as readonly Plain[]).some((one) => under(one, 'removed-by') !== undefined)
    );
}

// value: the one sentence a file of the Library gives about itself, its summary.
export function summary(raw: Uint8Array): string {
    try {
        const written = documentOf(raw).get('summary');
        return typeof written === 'string' ? written : '';
    } catch {
        return '';
    }
}
