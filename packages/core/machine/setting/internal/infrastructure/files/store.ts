import { noFile, noFolder } from '../../../../../engine/system/contract/errors.ts';
import type { Files, Seen } from '../../../../../engine/system/contract/files.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { composerOf, decode } from '../../../../../kernel/schema/composer.ts';
import type { Yaml } from '../../../../../kernel/schema/composer.ts';
import { plain } from '../../../../../kernel/schema/schema.ts';
import { timeOf } from '../../../../../kernel/schema/time.ts';
import type { Shelf, Values } from '../../application/gateway/contract.ts';
import type { Declared } from '../../domain/setting.ts';

// value: the most bytes a declaration or a file of values is read at.
export const most = 1_048_576;

// value: the folder the values of each machine are kept in.
const folder = '.spwn/settings';

// value: whether the door said the name is not there, the file or a folder on its way.
export function missing(error: unknown): boolean {
    const code = held(error)?.mode.code;
    return code === noFile.code || code === noFolder.code;
}

const forms = { mapping: 'a map', sequence: 'a list' } as const;

function refused(path: string, says: string): TypeError {
    return new TypeError(`\`${path}\` ${says}`);
}

// invariant: a map or a list of a declaration carries no tag of its own writing, as no scalar does.
function shaped(y: Yaml, kind: keyof typeof forms, path: string): readonly Yaml[] {
    if (y.explicit) {
        throw refused(
            path,
            `is tagged \`${y.tag}\`: a declaration is read as it is written, with no tag`,
        );
    }
    if (y.kind !== kind) {
        throw refused(path, `is not ${forms[kind]}`);
    }
    return y.content;
}

// value: what a map holds at a key, or nothing when the key is not written.
function at(map: readonly Yaml[], key: string): undefined | Yaml {
    const found = map.findIndex((one, index) => index % 2 === 0 && one.value === key);
    return found === -1 ? undefined : map[found + 1];
}

// invariant: a name or a value is a text as it is written: a scalar go-yaml reads as a number, a yes or no, a time or
// nothing is not one, and neither is a map or a list, so each is refused for the owner to quote.
function textOf(y: undefined | Yaml, path: string): string {
    if (y === undefined) {
        throw refused(path, 'is not written: a setting is named by a text');
    }
    if (y.kind !== 'scalar') {
        throw refused(
            path,
            `is ${y.kind === 'mapping' ? forms.mapping : forms.sequence}, not a text: quote it`,
        );
    }
    if (y.tag !== '!!str' || (y.plain && timeOf(y.value) !== null)) {
        throw refused(path, `is written \`${y.value}\`, which is not a text: quote it`);
    }
    return y.value;
}

// invariant: the settings an entry of the store declares, read strictly: one document, no anchor, alias, merge key or
// tag; `settings`, when written, a list of maps, each a `name` and, when written, `values`, a list; the name and every
// value a text. Whatever else an entry says is the plugin's.
function declaredIn(read: Uint8Array): readonly Declared[] {
    plain(read);
    const decoded = decode(composerOf(read));
    const [document] = decoded.kind === 'node' ? decoded.node.content : [];
    if (document === undefined) {
        return [];
    }
    const settings = at(shaped(document, 'mapping', 'the declaration'), 'settings');
    if (settings === undefined) {
        return [];
    }
    return shaped(settings, 'sequence', 'settings').map((entry, index) => {
        const path = `settings[${String(index)}]`;
        const map = shaped(entry, 'mapping', path);
        const values = at(map, 'values');
        const listed = values === undefined ? [] : shaped(values, 'sequence', `${path}.values`);
        return {
            ...(at(map, 'hidden') === undefined && at(map, 'secret') === undefined
                ? {}
                : { hidden: true }),
            name: textOf(at(map, 'name'), `${path}.name`),
            values: listed.map((one, place) => textOf(one, `${path}.values[${String(place)}]`)),
        };
    });
}

// invariant: the values of a machine are an object of texts, read as Go's JSON reads them: a byte order mark is no
// JSON; `null` is no object of texts.
function valuesIn(read: Uint8Array): Map<string, string> {
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { ignoreBOM: true }).decode(read));
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new TypeError('the values of a machine are no object of texts');
    }
    return new Map(
        Object.entries(parsed).map(([name, value]) => {
            if (typeof value !== 'string') {
                throw new TypeError(`the value of ${name} is no text`);
            }
            return [name, value];
        }),
    );
}

// value: the settings of a project folder, read and written through the door of its files: the ones the plugins of
// its store hold, each declared in the `store/plugins/<plugin>.yaml` of the plugin that holds it, and the values
// kept in `.spwn/settings/<machine>.json`, or in the folder given below the files, each machine by the word it is
// handed.
export class Store implements Shelf, Values {
    readonly #files: Files;
    readonly #folder: string;

    constructor(files: Files, kept: string = folder) {
        this.#files = files;
        this.#folder = kept;
    }

    async #entries(): Promise<readonly Declared[]> {
        const entries: Declared[] = [];
        const context = background();
        let plugins: readonly string[];
        try {
            plugins = await this.#files.list(context, 'store/plugins');
        } catch (error) {
            if (missing(error)) {
                return [];
            }
            throw error;
        }
        for (const plugin of plugins.filter((one) => one.endsWith('.yaml'))) {
            let read: Uint8Array;
            try {
                ({ bytes: read } = await this.#files.read(
                    context,
                    `store/plugins/${plugin}`,
                    most,
                ));
            } catch (error) {
                if (missing(error)) {
                    continue;
                }
                throw error;
            }
            entries.push(...declaredIn(read));
        }
        return entries;
    }
    async snapshot(): Promise<Shelf> {
        const entries = await this.#entries();
        return {
            names: async () => await Promise.resolve(entries.map((entry) => entry.name)),
            setting: async (name) => {
                const found = entries.find((entry) => entry.name === name);
                return await Promise.resolve(
                    found === undefined
                        ? ([{ name: '', values: [] }, false] as const)
                        : ([found, true] as const),
                );
            },
        };
    }
    readonly setting = async (name: string): Promise<readonly [Declared, boolean]> => {
        const shelf = await this.snapshot();
        return await shelf.setting(name);
    };

    readonly set = async (machine: string, name: string, value: string): Promise<void> => {
        const [kept, seen] = await this.#values(machine);
        kept.set(name, value);
        await this.#write(machine, kept, seen);
    };

    readonly all = async (machine: string): Promise<ReadonlyMap<string, string>> => {
        const [kept] = await this.#values(machine);
        return kept;
    };

    readonly get = async (machine: string, name: string): Promise<readonly [string, boolean]> => {
        const [kept] = await this.#values(machine);
        const value = kept.get(name);
        return value === undefined ? ['', false] : [value, true];
    };

    readonly unset = async (machine: string, name: string): Promise<void> => {
        const [kept, seen] = await this.#values(machine);
        kept.delete(name);
        await this.#write(machine, kept, seen);
    };

    #file(machine: string): string {
        return `${this.#folder}/${machine}.json`;
    }

    async #values(machine: string): Promise<readonly [Map<string, string>, Seen]> {
        try {
            const read = await this.#files.read(background(), this.#file(machine), most);
            return [valuesIn(read.bytes), read.seen];
        } catch (error) {
            if (missing(error)) {
                return [new Map(), { sum: '', there: false }];
            }
            throw error;
        }
    }

    // invariant: the values of a machine are replaced whole, held against what was read of them, their names sorted,
    // two spaces deep, as Go writes a map; never past the bytes they are read at, so a file written is a file read.
    async #write(machine: string, kept: ReadonlyMap<string, string>, seen: Seen): Promise<void> {
        const sorted = [...kept].toSorted(([a], [b]) => (a < b ? -1 : 1));
        const raw =
            sorted.length === 0
                ? '{}'
                : `{\n${sorted.map(([name, value]) => `  ${marshal(name)}: ${marshal(value)}`).join(',\n')}\n}`;
        const data = new TextEncoder().encode(`${raw}\n`);
        if (data.byteLength > most) {
            throw new RangeError(
                `the values of ${machine} would hold ${String(data.byteLength)} bytes, more than the ${String(most)} they are read at`,
            );
        }
        const context = background();
        await this.#files.make(context, this.#folder);
        await this.#files.write(context, this.#file(machine), { data, mode: 0o644, seen });
    }
}
