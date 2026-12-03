import { noFile, noFolder } from '../../../../../engine/system/contract/errors.ts';
import type { Files, Seen } from '../../../../../engine/system/contract/files.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { plain } from '../../../../../kernel/schema/schema.ts';
import type { Plain } from '../../../../../kernel/schema/schema.ts';
import type { Shelf, Values } from '../../application/gateway/contract.ts';
import type { Declared } from '../../domain/setting.ts';

// value: the most bytes a declaration or a file of values is read at.
const most = 1_048_576;

// value: the folder the values of each machine are kept in.
const folder = '.spwn/settings';

// value: whether the door said the name is not there, the file or a folder on its way.
function missing(error: unknown): boolean {
    const code = held(error)?.mode.code;
    return code === noFile.code || code === noFolder.code;
}

function isMap(value: Plain | undefined): value is ReadonlyMap<string, Plain> {
    return value instanceof Map;
}

// value: a scalar of a declaration as text, as go-yaml writes one into a text field: nothing is empty.
function textOf(value: Plain | undefined): string {
    if (value === null || value === undefined || typeof value === 'object') {
        return '';
    }
    return String(value);
}

// invariant: the settings an entry of the store declares, read by the strict tree every file of the program is read
// by: the list under `settings`, each a name and the values it takes; whatever else the entry says is the plugin's.
function declaredIn(read: Uint8Array): readonly Declared[] {
    const document = plain(read);
    const settings = isMap(document) ? document.get('settings') : undefined;
    if (!Array.isArray(settings)) {
        return [];
    }
    const entries: readonly Plain[] = settings;
    return entries.filter(isMap).map((entry) => {
        const values = entry.get('values');
        const listed: readonly Plain[] = Array.isArray(values) ? values : [];
        return { name: textOf(entry.get('name')), values: listed.map((one) => textOf(one)) };
    });
}

function valuesIn(read: Uint8Array): Map<string, string> {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(read));
    if (parsed === null) {
        return new Map();
    }
    if (typeof parsed !== 'object' || Array.isArray(parsed)) {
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
// kept in `.spwn/settings/<machine>.json`.
export class Store implements Shelf, Values {
    readonly #files: Files;

    constructor(files: Files) {
        this.#files = files;
    }

    readonly setting = async (name: string): Promise<readonly [Declared, boolean]> => {
        const context = background();
        let plugins: readonly string[];
        try {
            plugins = await this.#files.list(context, 'store/plugins');
        } catch (error) {
            if (missing(error)) {
                return [{ name: '', values: [] }, false];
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
            const found = declaredIn(read).find((one) => one.name === name);
            if (found !== undefined) {
                return [{ name, values: found.values }, true];
            }
        }
        return [{ name: '', values: [] }, false];
    };

    readonly set = async (machine: string, name: string, value: string): Promise<void> => {
        const [kept, seen] = await this.#values(machine);
        kept.set(name, value);
        await this.#write(machine, kept, seen);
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
        return `${folder}/${machine}.json`;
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
    // two spaces deep, as Go writes a map.
    async #write(machine: string, kept: ReadonlyMap<string, string>, seen: Seen): Promise<void> {
        const sorted = [...kept].toSorted(([a], [b]) => (a < b ? -1 : 1));
        const raw =
            sorted.length === 0
                ? '{}'
                : `{\n${sorted.map(([name, value]) => `  ${marshal(name)}: ${marshal(value)}`).join(',\n')}\n}`;
        const context = background();
        await this.#files.make(context, folder);
        await this.#files.write(context, this.#file(machine), {
            data: new TextEncoder().encode(`${raw}\n`),
            mode: 0o644,
            seen,
        });
    }
}
