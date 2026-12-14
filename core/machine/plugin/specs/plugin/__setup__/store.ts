import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Extension } from '../../../../../extension/extension.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';
import type { Declared } from '../../../internal/application/followed.ts';
import { confine, escalates, Shelf } from './bench.ts';
import { rootOf } from './sudo.adapter.ts';
import { World } from './world.adapter.ts';
import type { System } from './world.adapter.ts';

const encoder = new TextEncoder();

// value: the folder of the store's plugins, each a manifest `<name>.yaml` and the files it keeps in `<name>/`.
export const folder = join(import.meta.dir, '../../../../../../store/plugins');

// value: every plugin of the store, by its Library name, `@spwn/<name>`, in the order of its files.
export const stored: readonly string[] = readdirSync(folder)
    .filter((file) => file.endsWith('.yaml'))
    .map((file) => `@spwn/${file.slice(0, -'.yaml'.length)}`)
    .toSorted();

// value: the bare name of a plugin of the store, from its Library name; none for a plugin of another source.
function bare(name: string): string | undefined {
    return /^@spwn\/(?<name>[^/]+)$/u.exec(name)?.groups?.name;
}

// invariant: a file a plugin of the store keeps is read below the plugin's own folder of the store, as the program
// reads it from the store it carries: by a path of clean steps, none hidden, and none for a plugin of another source.
function kept(library: Library, plugin: string, from: string): Uint8Array | undefined {
    const name = bare(plugin);
    const steps = from.split('/');
    if (steps.some((step) => step === '' || step === '..' || /^[._]/u.test(step))) {
        return undefined;
    }
    if (name === undefined) {
        const given = library.files?.get(from);
        return given === undefined ? undefined : encoder.encode(given);
    }
    const path = join(folder, name, ...steps);
    return existsSync(path) ? readFileSync(path) : undefined;
}

// value: the Library of the proofs: the plugins given, each by its Library name and its file's bytes, and beside them
// every plugin of the store as its file says it, unless the store is left out; and the files a plugin given beside
// the store keeps, by the path its file names them by.
export type Library = {
    readonly beside: ReadonlyMap<string, string>;
    readonly store: boolean;
    readonly files?: ReadonlyMap<string, string>;
};

const theStore: Library = { beside: new Map(), store: true };

// value: the file of a plugin of the Library: one given beside the store, else the store's own; none for neither.
function manifestOf(library: Library, name: string): Uint8Array | undefined {
    const given = library.beside.get(name);
    if (given !== undefined) {
        return encoder.encode(given);
    }
    const own = library.store ? bare(name) : undefined;
    const file = own === undefined ? '' : join(folder, `${own}.yaml`);
    return file !== '' && existsSync(file) ? readFileSync(file) : undefined;
}

export type Readers = {
    readonly [Each in 'file' | 'plugin' | 'plugins']-?: NonNullable<Given[Each]>;
};

// value: what the program hands the brick of the Library: a plugin's file, the names of every plugin, and a file the
// store keeps for a plugin.
export function readers(library: Library = theStore): Readers {
    return {
        file: async (_context, plugin, from) => await Promise.resolve(kept(library, plugin, from)),
        plugin: async (_context, name) => {
            const raw = manifestOf(library, name);
            return await Promise.resolve([raw ?? new Uint8Array(), raw !== undefined] as const);
        },
        plugins: async () =>
            await Promise.resolve(
                [...(library.store ? stored : []), ...library.beside.keys()].toSorted(),
            ),
    };
}

// value: what the file dev follows declares, by key, as the engine reads it; none for a machine that follows no file.
export function following(documents: Readonly<Record<string, string>> | undefined): Declared {
    return async (_context, _machine, key) =>
        await Promise.resolve(
            documents === undefined
                ? (['', '', false] as const)
                : (['dev.machinefile', documents[key] ?? '', true] as const),
        );
}

// value: a machine of the world named dev, on the system given, which plans and installs through the brick over the
// Library and the packs given, as the program composes it, root reached as in a guest, reading what the file it follows
// declares, none unless given; and the shelf of its records.
export function inWorld(
    os: System,
    library: Library = theStore,
    packs: ReadonlyMap<string, string> = new Map(),
    declared?: Declared,
): World & { readonly shelf: Shelf; readonly part: Extension } {
    const shelf = new Shelf();
    const part: Extension = compose({
        confine,
        escalates,
        ...readers(library),
        pack: async (_context, name) => {
            const raw = packs.get(name);
            return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
        },
        root: rootOf,
        shelf,
        declared,
    });
    return Object.assign(new World('dev', part, os), { part, shelf });
}

// value: the plan of the plugins named on dev, as the command line asks it: its exit, its answer and its refusal.
export async function planOf(
    machine: World,
    ...named: readonly string[]
): ReturnType<World['command']> {
    return await machine.command('plugins', 'plan', '--on', 'dev', ...named);
}
