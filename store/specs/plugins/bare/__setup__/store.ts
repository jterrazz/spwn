import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { installer } from '../../__setup__/installer.ts';

const at = join(import.meta.dir, '../../../../machines');

type Scripted = {
    readonly family?: string;
    readonly from?: string;
    readonly os?: string;
    readonly run?: string;
    readonly url?: string;
};

type Check = { readonly name: string; readonly read?: readonly string[] };

type Named = {
    readonly checks?: Readonly<Record<string, string>>;
    readonly packs?: readonly string[];
    readonly plugins?: readonly (string | { readonly name: string })[];
};

type Plugin = {
    readonly app?: {
        readonly install?: Readonly<Record<string, unknown>> & {
            readonly script?: readonly Scripted[] | Scripted;
        };
        readonly prefer?: Readonly<Record<string, string>>;
    };
    readonly checks?: readonly Check[];
    readonly provides?: readonly string[];
    readonly requires?: readonly string[];
};

export type Role = {
    readonly checks: Readonly<Record<string, string>>;
    readonly name: string;
    readonly plugins: readonly string[];
};

const isFile = (value: unknown): value is Named | Plugin =>
    typeof value === 'object' && value !== null;
const isPlugin = (value: Named | Plugin): value is Plugin =>
    !('plugins' in value || 'packs' in value);
const isNamed = (value: Named | Plugin): value is Named => 'plugins' in value || 'packs' in value;

function yaml(path: string): Named | Plugin {
    const value: unknown = Bun.YAML.parse(readFileSync(join(at, path), 'utf8'));
    if (!isFile(value)) {
        throw new Error(path);
    }
    return value;
}

function pluginAt(path: string): Plugin {
    const value = yaml(path);
    if (!isPlugin(value)) {
        throw new Error(path);
    }
    return value;
}

function namedAt(path: string): Named {
    const value = yaml(path);
    if (!isNamed(value)) {
        throw new Error(path);
    }
    return value;
}

const listed = (folder: string): readonly string[] =>
    readdirSync(join(at, folder))
        .filter((file) => file.endsWith('.yaml'))
        .map((file) => file.slice(0, -'.yaml'.length));

const short = (name: string): string => name.replace('@spwn/', '');

export const plugins: ReadonlyMap<string, Plugin> = new Map(
    listed('plugins').map((name) => [name, pluginAt(`plugins/${name}.yaml`)] as const),
);

const namesOf = ({ plugins: all = [] }: Named): readonly string[] =>
    all.map((one) => short(typeof one === 'string' ? one : one.name));

export const roles: readonly Role[] = listed('machinefiles').map((name) => {
    const role = namedAt(`machinefiles/${name}.yaml`);
    const packed = (role.packs ?? []).flatMap((pack) =>
        namesOf(namedAt(`packs/${short(pack)}.yaml`)),
    );
    return { checks: role.checks ?? {}, name, plugins: [...packed, ...namesOf(role)] };
});

// value: the plugins given and every one they require.
export function closureOf(names: readonly string[]): ReadonlySet<string> {
    const all = new Set(names);
    for (const name of all) {
        for (const next of plugins.get(name)?.requires ?? []) {
            all.add(short(next));
        }
    }
    return all;
}

// value: the scripts of a plugin that run on an Ubuntu, those written for a Mac alone left out.
export function scriptsOf(name: string): readonly Scripted[] {
    const script = plugins.get(name)?.app?.install?.script ?? [];
    const all: readonly Scripted[] = 'length' in script ? script : [script];
    return all.filter((one) => one.os !== 'macos' && one.family !== 'macos');
}

export const textOf = (name: string, script: Scripted): string => installer(name, script);

// value: the shell files a plugin keeps beside its installer: the samples a person runs.
export function samplesOf(name: string): readonly string[] {
    const folder = join(at, 'plugins', name);
    return existsSync(folder)
        ? readdirSync(folder)
              .filter((file) => file.endsWith('.sh'))
              .map((file) => readFileSync(join(folder, file), 'utf8'))
        : [];
}

// value: the programs a coding agent starts for a plugin, as its mcp.json names them.
export function startedOf(name: string): readonly string[] {
    const file = join(at, 'plugins', name, 'mcp.json');
    return existsSync(file)
        ? [...readFileSync(file, 'utf8').matchAll(/"command": "(?<command>[^"]+)"/gu)].map(
              ({ groups }) => groups?.command ?? '',
          )
        : [];
}
