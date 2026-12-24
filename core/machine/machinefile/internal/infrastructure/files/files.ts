import { basename, dirname, isAbsolute, resolve } from 'node:path';

import { tellSource } from '../../../../../engine/host/told.ts';
import { noFolder, noFile as noSystemFile } from '../../../../../engine/system/contract/errors.ts';
import type { Files as Door } from '../../../../../engine/system/contract/files.ts';
import type { Kernel } from '../../../../../engine/system/contract/kernel.ts';
import { marshalPlain } from '../../../../../kernel/call/plain.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { plain } from '../../../../../kernel/schema/schema.ts';
import type { Plain } from '../../../../../kernel/schema/schema.ts';
import { libraryName, projectPrefix } from '../../../contract/machinefile.ts';
import { unreadable } from '../../../contract/modes.ts';
import type { Files, Holds } from '../../application/gateway/files.ts';

// value: the most bytes of a Machinefile that is read.
const most = 1_048_576;

function isKeyed(document: Plain): document is ReadonlyMap<string, Plain> {
    return document instanceof Map;
}

// invariant: a Machinefile is one YAML document of keys, read by the strict tree every file of the program is read by:
// each key's document is written as JSON as Go writes what go-yaml decoded; a file that holds nothing declares nothing,
// and a list or a text is no document of keys. A key that is nothing (`null:`, `~:`) is refused, where go-yaml leaves it
// out with its value.
function keyed(read: Uint8Array): ReadonlyMap<string, string> {
    const document = plain(read, 'refusing');
    if (document === null) {
        return new Map();
    }
    if (!isKeyed(document)) {
        throw new TypeError(
            'it is no document of keys: a Machinefile holds one key per thing the machine should have',
        );
    }
    return new Map([...document].map(([key, value]) => [key, marshalPlain(value)]));
}

function callable(value: unknown): value is (...args: readonly unknown[]) => unknown {
    return typeof value === 'function';
}

// value: the door of a project, and where a path really is, a relative one from the project's folder, none where nobody
// can say it.
export type Placed = Door & Pick<Files, 'real'>;

// invariant: a Machinefile named by an absolute path, the one the command line makes of a path typed in the owner's
// folder (E2E-FIX-A #1), is read through the door of the folder that holds it, opened as every folder is, and by its
// own name alone; any other name is read below the project's folder, as before. Every other act of the door is the
// project's.
export function placed(
    { files: door, path: root }: { readonly files: Door; readonly path: string },
    open: (root: string) => Promise<Door>,
    realpath?: Kernel['boot']['realpath'],
): Placed {
    const real = async (name: string): Promise<string> => {
        const path = resolve(root, name);
        const found = await realpath?.(path);
        return found === undefined || 'errno' in found ? path : found.value;
    };
    const read: Door['read'] = async (context, name, limit) => {
        if (!isAbsolute(name)) {
            return await door.read(context, name, limit);
        }
        const folder = await open(dirname(name));
        return await folder.read(context, basename(name), limit);
    };
    return new Proxy(door, {
        get: (target, key) => {
            if (key === 'read') {
                return read;
            }
            if (key === 'real') {
                return realpath && real;
            }
            const value: unknown = Reflect.get(target, key);
            return callable(value) ? value.bind(target) : value;
        },
    });
}

// value: the Machinefiles of a project, written as YAML, read through the door: a relative name below the project's
// folder alone, an absolute one from the folder that holds it (`placed`).
export function projectOf(door: Door): Files {
    return {
        read: async (context, name) => {
            let bytes: Uint8Array;
            try {
                const read = await door.read(context, name, most);
                ({ bytes } = read);
            } catch (error) {
                const code = held(error)?.mode.code;
                if (code === noSystemFile.code || code === noFolder.code) {
                    return [new Map(), false];
                }
                throw unreadable.because('', error);
            }
            tellSource(context, 'file', name, bytes);
            return [keyed(bytes), true];
        },
    };
}

// value: a Machinefile of the Library by its name, as the program reads it: its bytes, whether its source holds it,
// the commit a shared source's record holds, the one it was read at, and where that source comes from, none for a source
// that is not shared.
export type Library = (
    context: Context,
    name: string,
) => Promise<readonly [raw: Uint8Array, found: boolean, commit?: string, origin?: string]>;

// value: the folder of the project a Machinefile named by its path is read below, when it is read for an image.
const machines = 'machines';

// invariant: a path of the project names a Machinefile for an image only when it is clean, relative and below the
// folder `machines/`: no empty step, no `.` or `..`, no backslash and no NUL, so no spelling of it reaches a file
// outside that folder, `../../etc/passwd` and `machines/../secret.yaml` included.
function confined(path: string): boolean {
    const steps = path.split('/');
    return (
        !path.includes('\\') &&
        !path.includes('\0') &&
        steps.length > 1 &&
        steps[0] === machines &&
        steps.every((step) => step !== '' && step !== '.' && step !== '..')
    );
}

// invariant: only the initial recipe can select a project. Every parent goes through imaging
// under that same door, so an extends cannot supply another root.
export async function recipeFile(
    project: Door,
    folder: ((root: string) => Promise<Door>) | undefined,
    file: string,
): Promise<readonly [Door, string]> {
    if (!file.startsWith(projectPrefix)) {
        return [project, file];
    }
    const slash = file.indexOf('/');
    const path = file.slice(slash + 1);
    const root = decodeURIComponent(file.slice(projectPrefix.length, slash));
    if (
        !folder ||
        !isAbsolute(root) ||
        root.includes('\0') ||
        resolve(root) !== root ||
        !confined(pathOf(path))
    ) {
        throw unreadable.of(path);
    }
    return [await folder(root), path];
}

// value: a word of a file of the Library as text, its JSON read: none when the file does not say it.
function textOf(name: string, word: string, json: string | undefined): string | undefined {
    if (json === undefined) {
        return undefined;
    }
    const value: unknown = JSON.parse(json);
    if (typeof value !== 'string') {
        throw new TypeError(`${name}: its ${word} is no text`);
    }
    return value;
}

// invariant: an image of the Library is read as a Machinefile whose one key is `vm`, a sealed build: `vm.image.from` is
// the base it says it starts from, and `vm.image.bake` the plugins it says are cooked in it, each named in the source
// the image is named in (`@spwn/ubuntu-24.04` cooking `git` bakes `@spwn/git`); its other words, its system among them,
// describe it and declare nothing (plan amendment 112).
function imaged(name: string, keys: ReadonlyMap<string, string>): ReadonlyMap<string, string> {
    const from = textOf(name, 'from', keys.get('from'));
    const cooked: unknown = JSON.parse(keys.get('cooked') ?? 'null');
    if (cooked !== null && !Array.isArray(cooked)) {
        throw new TypeError(`${name}: what it cooks is no list of names`);
    }
    const words: readonly unknown[] = cooked ?? [];
    if (!words.every((one) => typeof one === 'string')) {
        throw new TypeError(`${name}: what it cooks is no list of names`);
    }
    const source = name.startsWith('@') ? name.slice(0, name.indexOf('/') + 1) : '';
    const bake = words.map((one) => `${source}${one}`);
    const image = from === undefined ? { bake } : { bake, from };
    const family = systemOf(keys);
    return new Map([['vm', JSON.stringify({ image: { ...image, system: family } })]]);
}

// value: what an image says of its system, each word that is text.
function holdsOf(keys: ReadonlyMap<string, string>): Holds | undefined {
    const system: unknown = JSON.parse(keys.get('system') ?? 'null');
    const said = new Map(
        typeof system === 'object' && system !== null ? Object.entries(system) : [],
    );
    const word = (key: string): string | undefined => {
        const value: unknown = said.get(key);
        return typeof value === 'string' && value !== '' ? value : undefined;
    };
    const [os, arch, version] = [word('os'), word('arch'), word('version')];
    return os === undefined
        ? undefined
        : {
              os,
              ...(arch === undefined ? {} : { arch }),
              ...(version === undefined ? {} : { version }),
          };
}

function systemOf(keys: ReadonlyMap<string, string>): string | undefined {
    const os = holdsOf(keys)?.os;
    const family =
        os === 'ubuntu' || os === 'debian' || os === 'linux'
            ? 'linux'
            : os === 'macos'
              ? 'macos'
              : undefined;
    return family;
}

function pathOf(name: string): string {
    return name.startsWith('./') ? name.slice(2) : name;
}

// invariant: a Machinefile an image is built from, named by a path, is read only below the project's folder
// `machines/`, and any other path is refused before the project is read; a Library name is read where `sourced` reads
// it.
export function imaging(files: Files): Files {
    return {
        read: async (context, name) => {
            if (!libraryName(name) && !confined(pathOf(name))) {
                throw unreadable.of(
                    `${name}: a Machinefile of the project is read by a clean path below its folder ${machines}/, and this one is not`,
                );
            }
            return await files.read(context, name);
        },
    };
}

// invariant: a Library name is read from the Library alone, never from the project, a shared source at the commit its
// record holds, and a path from the project alone, `./` before it said and left: `./machines/dev.yaml` is the project's
// `machines/dev.yaml`. A file of the Library says its kind, its summary and its title, the Library's own words, which no key owns:
// one of kind `image` is read as its build, one of another kind than `machinefile` is refused, and the three are left out
// of what it declares. With no Library, a Library name is a file nobody gives.
export function sourced(project: Files, library: Library | undefined): Files {
    return {
        holds: async (context, name) => {
            const [raw, found] =
                libraryName(name) && library !== undefined
                    ? await library(context, name)
                    : [new Uint8Array(), false];
            const keys = found ? keyed(raw) : new Map<string, string>();
            return keys.get('kind') === '"image"' ? holdsOf(keys) : undefined;
        },
        read: async (context, name) => {
            if (!libraryName(name)) {
                return await project.read(context, pathOf(name));
            }
            if (library === undefined) {
                return [new Map(), false];
            }
            const [raw, found, commit = '', origin = ''] = await library(context, name);
            if (!found) {
                return [new Map(), false];
            }
            tellSource(context, 'file', name, raw);
            const keys = new Map(keyed(raw));
            const kind = keys.get('kind') ?? '';
            if (kind === '"image"') {
                return [imaged(name, keys), true, commit, origin];
            }
            if (kind !== '"machinefile"') {
                throw new Error(
                    `${name}: a file of the Library whose kind is ${kind === '' ? 'none' : kind}, where a Machinefile says \`kind: machinefile\``,
                );
            }
            keys.delete('kind');
            keys.delete('summary');
            keys.delete('title');
            return [keys, true, commit, origin];
        },
    };
}
