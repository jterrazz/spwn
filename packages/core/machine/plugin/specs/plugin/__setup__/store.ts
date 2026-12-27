import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Extension } from '../../../../../extension/extension.ts';
import type { Ran } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';
import type { Declared } from '../../../internal/application/followed.ts';
import { source } from '../../../internal/application/source.ts';
import { confine, escalates, installing, recordOf, Shelf } from './bench.ts';
import { rootOf } from './sudo.adapter.ts';
import { World } from './world.adapter.ts';
import type { System } from './world.adapter.ts';

const encoder = new TextEncoder();

// value: the sum of a plugin written as the text given, beside which it keeps no file, as a step of its script shows it.
export function sumOf(text: string): string {
    return source(encoder.encode(text), []);
}

// value: the folder of the store's plugins, each a manifest `<name>.yaml` and the files it keeps in `<name>/`.
export const folder = join(import.meta.dir, '../../../../../../../store/machines/plugins');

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
    if (name === undefined || library.beside.has(plugin)) {
        const given = library.files?.get(`${plugin}/${from}`) ?? library.files?.get(from);
        if (given !== undefined) {
            return encoder.encode(given);
        }
    }
    if (name === undefined) {
        return undefined;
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
    // value: why a source of the Library cannot be read, none when each can.
    readonly away?: Error | undefined;
    // value: the kernel's wait, which limits a read; none unless given.
    readonly wait?: Given['wait'];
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
        plugins: async (_context, unread) => {
            if (library.away !== undefined) {
                unread?.(library.away);
            }
            return await Promise.resolve(
                [...(library.store ? stored : []), ...library.beside.keys()].toSorted(),
            );
        },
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
        wait: library.wait,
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

type Conversion = {
    readonly name: string;
    readonly os: 'linux' | 'macos';
    readonly previous: string;
    readonly current: string;
    readonly body: string;
    readonly run: () => Ran;
    readonly library?: ReadonlyMap<string, string>;
    readonly files?: ReadonlyMap<string, string>;
};

function planData(raw: string): { digest?: unknown; steps?: unknown } {
    const data: unknown = JSON.parse(raw);
    return typeof data === 'object' && data !== null ? data : {};
}

// value: a machine that ran the previous manifest's installer, with what that manifest checks for now in place.
async function converted(given: Conversion, beside: ReadonlyMap<string, string>) {
    const { files = new Map<string, string>(), name, os, previous } = given;
    const dev = inWorld(os === 'macos' ? 'bare macos' : os, { beside, files, store: true });
    if (os === 'macos') {
        dev.held.add('brew').add('path:/bin/zsh').add('path:/System/Library/Fonts');
    }
    const first = await dev.command(...installing(name));
    const path = /installed-if: \{ path: (?<path>\S+) \}/u.exec(previous)?.groups?.path;
    if (path !== undefined) {
        dev.held.add(`path:${path}`);
    }
    return { dev, first, record: await recordOf(dev.shelf, background(), name) };
}

export async function convert(given: Conversion) {
    const { body, current, library, name, previous, run } = given;
    const beside = new Map(library).set(name, previous);
    const { dev, first, record } = await converted(given, beside);
    beside.set(name, current);
    let count = 0;
    dev.scripts.set(body, () => {
        count += 1;
        return run();
    });
    const plan = await planOf(dev, name);
    const { digest } = planData(plan[1]);
    const second = await dev.command(...installing(name), '--seen', String(digest));
    const now = await recordOf(dev.shelf, background(), name);
    const next = await planOf(dev, name);
    return {
        commands: [first, plan, second, next].map(([exit, , error]) => [exit, error]),
        before: [record?.way, record?.begun],
        after: [now?.names, now?.begun, now?.added],
        changed: now?.source !== record?.source,
        count,
        steps: planData(next[1]).steps,
    };
}

// value: an Ubuntu with a Node of the person and unzip, which agent-browser and Bun need, so its plan brings Bun alone.
export function ubuntu(): ReturnType<typeof inWorld> {
    const dev = inWorld('linux');
    dev.held.add('node:v22.19.0');
    dev.held.add('path:/usr/bin/unzip');
    return dev;
}
