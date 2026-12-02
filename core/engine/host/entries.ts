import type { Kind } from '../../extension/concepts.ts';
import type { Entry } from '../../extension/machine.ts';
import { byBytes, quote } from '../../kernel/call/json.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { held } from '../../kernel/failure/failure.ts';
import { plain } from '../../kernel/schema/schema.ts';
import type { Plain } from '../../kernel/schema/schema.ts';
import { noFolder } from '../system/contract/errors.ts';
import type { Files } from '../system/contract/files.ts';

// value: the most bytes an entry is read at.
const mostEntry = 1_048_576;

// value: a shelf of entries: the names right under its folder of a kind, and the bytes of one of its files, each a
// failure thrown where it is read.
type Shelf = {
    readonly names: () => readonly string[];
    readonly read: (name: string) => Uint8Array;
};

// value: the shelf an extension ships, the files it embeds right under `store/<kind>/`, sorted as a folder lists them;
// a file of a folder beside an entry is none of them.
function shipped(kind: Kind): Shelf {
    const names = [...kind.shipped.keys()].filter((name) => !name.includes('/')).toSorted(byBytes);
    return {
        names: () => names,
        read: (name) => {
            const bytes = kind.shipped.get(name);
            if (bytes === undefined) {
                throw new Error(`open store/${kind.name}/${name}: file does not exist`);
            }
            return bytes;
        },
    };
}

type Fetched = { readonly bytes: Uint8Array } | { readonly failed: Error };

// value: the project's own shelf, read through the door of its files below its folder: a folder the door says is not
// there holds no entry, and each file is read before the shelf is, its failure kept for where Go meets it.
async function door(context: Context, kind: Kind, project: Files): Promise<Shelf> {
    const folder = `store/${kind.name}`;
    let names: readonly string[] = [];
    try {
        names = await project.list(context, folder);
    } catch (error) {
        if (held(error)?.mode.code !== noFolder.code) {
            throw error;
        }
    }
    const fetched = new Map<string, Fetched>();
    for (const name of names.filter((one) => one.endsWith('.yaml'))) {
        try {
            const read = await project.read(context, `${folder}/${name}`, mostEntry);
            fetched.set(name, { bytes: read.bytes });
        } catch (error) {
            fetched.set(name, {
                failed: error instanceof Error ? error : new Error(String(error)),
            });
        }
    }
    return {
        names: () => names,
        read: (name) => {
            const one = fetched.get(name);
            if (one === undefined) {
                throw new Error(`${folder}/${name}: not read`);
            }
            if ('failed' in one) {
                throw one.failed;
            }
            return one.bytes;
        },
    };
}

// value: a plain value as Go's `json.Marshal` writes what go-yaml decoded: a map's keys sorted by their bytes, a text
// quoted with HTML escaped, an integer whole, and a float as Go writes it; a float that is no number is an error.
function written(value: Plain): string {
    if (value === null || typeof value === 'boolean' || typeof value === 'bigint') {
        return String(value);
    }
    if (typeof value === 'string') {
        return quote(value);
    }
    if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
            const said = Number.isNaN(value) ? 'NaN' : value > 0 ? '+Inf' : '-Inf';
            throw new Error(`json: unsupported value: ${said}`);
        }
        return Object.is(value, -0) ? '-0' : String(value);
    }
    if (isMap(value)) {
        const keys = [...value.keys()].toSorted(byBytes);
        return `{${keys.map((key) => `${quote(key)}:${written(value.get(key) ?? null)}`).join(',')}}`;
    }
    return `[${value.map(written).join(',')}]`;
}

function isMap(value: Plain): value is ReadonlyMap<string, Plain> {
    return value instanceof Map;
}

function entry(on: Shelf, kind: Kind, name: string): string {
    const fields = plain(on.read(`${name}.yaml`));
    if (fields !== null && !isMap(fields)) {
        throw new Error('it is no map of keys: an entry is a document');
    }
    const document = fields === null ? new Map<string, Plain>() : new Map(fields);
    if (document.get('kind') !== kind.name) {
        throw new Error('it does not declare its own kind');
    }
    if (document.has('name')) {
        throw new Error(
            '`name` is no key of an entry: it is named by its file, so remove the line',
        );
    }
    document.delete('kind');
    document.set('name', name);
    const json = written(document);
    const refusal = kind.accepts(json);
    if (refusal !== undefined) {
        throw refusal;
    }
    return json;
}

// invariant: an entry is one file, `store/<kind>/<name>.yaml`, named by its file and declaring its kind alone, and
// its document is handed with that name under `name`; a folder beside it only carries its files. Nothing replaces an
// entry by its name: an entry of the project under the name of one the extension ships is refused, and every entry is
// one its kind accepts, or none is answered.
function filed(kind: Kind, shelves: readonly Shelf[]): readonly Entry[] {
    const found: Entry[] = [];
    for (const on of shelves) {
        for (const file of on.names()) {
            if (!file.endsWith('.yaml')) {
                continue;
            }
            const name = file.slice(0, -'.yaml'.length);
            const at = `store/${kind.name}/${name}.yaml`;
            if (found.some((one) => one.name === name)) {
                throw new Error(
                    `${at}: the extension ships an entry of that name, and nothing replaces one by its name: give yours another`,
                );
            }
            try {
                found.push({ document: entry(on, kind, name), name });
            } catch (error) {
                throw new Error(
                    `${at}: ${error instanceof Error ? error.message : String(error)}`,
                    { cause: error },
                );
            }
        }
    }
    return found.toSorted((one, other) => byBytes(one.name, other.name));
}

// value: the entries a kind ships, the one shelf there is with no door to a project: what composition judges.
export function shelved(kind: Kind): readonly Entry[] {
    return filed(kind, [shipped(kind)]);
}

// invariant: the project's entries are read through the door of its files alone, before the ones the extension ships;
// with no door, the shipped ones are the only shelf.
export async function entries(
    context: Context,
    kind: Kind,
    project: Files | undefined,
): Promise<readonly Entry[]> {
    if (project === undefined) {
        return shelved(kind);
    }
    return filed(kind, [await door(context, kind, project), shipped(kind)]);
}
