import type { Space } from '../../../application/gateway/engine.ts';
import type { Written } from '../../../application/page/document.ts';
import { lines } from './cells.ts';

/** Where a file of a Library comes from: the owner's folder, a source he follows, or what ships with Spwn. */
export type Source = 'spwn' | 'studio' | 'yours';

/**
 * A file of a Library: the folder it is in, by its place in the list of its shelf, its name, what it holds in a few
 * words, its source, and the folder of its members when what it holds are files.
 */
export type Row = {
    readonly folder: number;
    readonly holds: string;
    readonly members?: number;
    readonly name: string;
    readonly source: Source;
};

/** The Library of a space: its folders, the mark of what each holds, and its files. */
export type Shelf = {
    readonly folders: readonly string[];
    readonly marks: readonly string[];
    readonly rows: readonly Row[];
    readonly space: Space;
};

type Listed = readonly [
    folder: number,
    name: string,
    holds: string,
    source: Source,
    members?: number,
];

function shelf(
    space: Space,
    folders: readonly string[],
    marks: readonly string[],
    rows: readonly Listed[],
): Shelf {
    return {
        folders,
        marks,
        rows: rows.map(([at, name, holds, from, held]) => ({
            folder: at,
            holds,
            name,
            source: from,
            ...(held === undefined ? {} : { members: held }),
        })),
        space,
    };
}

/** The three sources of the reference: what each is called in a few words, and the sentence said of it. */
export const SOURCES: Readonly<Record<Source, readonly [short: string, says: string]>> = {
    spwn: [
        'built in',
        'What ships with Spwn: read only, written @spwn/name, it changes with each release',
    ],
    studio: [
        'shared',
        'A shared source you follow, a git repo: read only, and written @studio/name',
    ],
    yours: [
        'your folder',
        'Your own folder. A bare name always means a file here: you edit it, and you can publish it',
    ],
};
/** The sources, in the order of the tree. */
export const ORDER: readonly Source[] = ['yours', 'studio', 'spwn'];

/** The Library of Machine, of Agent and of OS, as the reference holds them. */
export const SHELVES: Readonly<Record<Space, Shelf>> = {
    agent: shelf(
        'agent',
        ['Agents', 'Teams', 'Skills'],
        ['agent', 'team', 'specs'],
        [
            [0, 'machine-guard', '@spwn/guard-a-border · report-to-the-chief', 'yours', 2],
            [0, 'wiki-owner', '@spwn/answer-for-a-domain · report-to-the-chief', 'yours', 2],
            [0, 'chief', '@spwn/brief-the-owner', 'spwn', 2],
            [0, 'guard', '@spwn/guard-a-border · @spwn/report-to-the-chief', 'spwn', 2],
            [0, 'owner', '@spwn/answer-for-a-domain · @spwn/report-to-the-chief', 'spwn', 2],
            [1, 'core', '@spwn/chief · machine-guard · @spwn/guard', 'yours', 0],
            [1, 'knowledge', '@spwn/chief · @spwn/owner', 'studio', 0],
            [1, 'solo', '@spwn/chief', 'spwn', 0],
            [2, 'report-to-the-chief', 'how an agent reports, and when', 'yours'],
            [2, 'review-a-diff', 'read a change against its spec', 'studio'],
            [2, 'report-to-the-chief', 'how an agent reports', 'spwn'],
            [2, 'guard-a-border', 'hold one abstraction for each cycle', 'spwn'],
            [2, 'answer-for-a-domain', 'own one domain under a chief', 'spwn'],
            [2, 'brief-the-owner', 'turn to the owner with one question', 'spwn'],
        ],
    ),
    machine: shelf(
        'machine',
        ['Machinefiles', 'Templates', 'Packs', 'Plugins', 'Images'],
        ['file', 'template', 'pack', 'plugin', 'image'],
        [
            [0, 'web-workstation', 'ubuntu-24.04 · 2 packs · 1 plugin', 'yours'],
            [0, 'design-bench', 'macos-26 · 1 pack · 1 plugin', 'yours'],
            [0, 'agent-host', 'ubuntu-24.04 · 1 pack', 'yours'],
            [0, 'base-ubuntu', 'ubuntu-24.04 · to extend', 'spwn'],
            [0, 'base-macos', 'macos-26 · to extend', 'spwn'],
            [1, 'web-product', 'ubuntu-24.04 · 1 pack · 1 plugin', 'studio'],
            [1, 'agent-bench', 'ubuntu-24.04 · 2 packs', 'studio'],
            [1, 'blank-macos', 'macos-26 and nothing else', 'spwn'],
            [2, 'web-development', '@spwn/git · @spwn/mise · @spwn/zed · git-signing', 'yours', 3],
            [2, 'agent-ready', '@spwn/claude-code · @spwn/codex · @spwn/gh', 'yours', 3],
            [2, 'remote-access', '@spwn/tailscale · @spwn/ssh-keys', 'studio', 3],
            [2, 'agent-ready', '@spwn/claude-code · @spwn/codex', 'spwn', 3],
            [3, 'git-signing', 'setting', 'yours'],
            [3, 'keyboard-and-dock', 'machine settings', 'yours'],
            [3, 'starship', 'application · settings', 'studio'],
            [3, 'git', 'application · settings', 'spwn'],
            [3, 'mise', 'application', 'spwn'],
            [3, 'zed', 'application · settings · skills', 'spwn'],
            [3, 'tailscale', 'application · setting', 'spwn'],
            [3, 'ssh-keys', 'setting', 'spwn'],
            [3, 'claude-code', 'application · skills', 'spwn'],
            [3, 'codex', 'application', 'spwn'],
            [3, 'gh', 'application · settings', 'spwn'],
            [4, 'web-base', 'ubuntu-24.04, baked with web-development', 'yours'],
            [4, 'ubuntu-24.04', 'what a machine starts from', 'spwn'],
            [4, 'macos-26', 'what a machine starts from', 'spwn'],
        ],
    ),
    os: shelf(
        'os',
        ['Projects', 'Workflows'],
        ['folder', 'flow'],
        [
            [0, 'spwn', 'release-pass · @studio/docs-gate', 'yours', 1],
            [0, 'site', '@spwn/weekly-retro', 'yours', 1],
            [0, 'web-product', '@spwn/release-pass · @spwn/weekly-retro', 'spwn', 1],
            [1, 'release-pass', 'gate, tag, publish', 'yours'],
            [1, 'docs-gate', 'every page passes the docs gate', 'studio'],
            [1, 'release-pass', 'gate and tag', 'spwn'],
            [1, 'weekly-retro', 'what the week taught, written down', 'spwn'],
        ],
    ),
};

const UBUNTU = '@spwn/ubuntu-24.04';
const MACOS = '@spwn/macos-26';

type Made = readonly [image: string, packs: readonly string[], plugins: readonly string[]];

// value: what each Machinefile and each template of the reference asks for: an image, its packs, its plugins.
const MADE: Readonly<Record<string, Made>> = {
    'agent-bench': [UBUNTU, ['@spwn/agent-ready', '@studio/remote-access'], []],
    'agent-host': [UBUNTU, ['agent-ready'], []],
    'blank-macos': [MACOS, [], []],
    'design-bench': [MACOS, ['web-development'], ['keyboard-and-dock']],
    'web-product': [UBUNTU, ['@studio/remote-access'], ['@studio/starship']],
    'web-workstation': [UBUNTU, ['web-development', '@studio/remote-access'], ['git-signing']],
};

/**
 * The Machinefiles a machine follows, in the order the reference lists them, each with the name and the colour of
 * its machine.
 */
export const FOLLOWED: readonly (readonly [file: string, machine: string, colour: string])[] = [
    ['web-workstation', 'linux-dev', 'blue'],
    ['design-bench', 'macos-dev', 'purple'],
    ['agent-host', 'demo', 'teal'],
];

/** The name of a folder of a shelf, as it is written in a path. */
export function folder(held: Shelf, at: number): string {
    return (held.folders[at] ?? '').toLowerCase();
}

/** What a file of a folder is, in one word. */
export function kind(held: Shelf, at: number): string {
    return folder(held, at).replace(/s$/u, '');
}

/** The name a file is written by: bare when it is yours, under its source otherwise. */
export function named(row: Row): string {
    return row.source === 'yours' ? row.name : `@${row.source}/${row.name}`;
}

/** The file of a folder that is written by a name, when there is one. */
export function found(held: Shelf, at: number, name: string): Row | undefined {
    return held.rows.find((row) => row.folder === at && named(row) === name);
}

/** The names a file holds. */
export function members(row: Row): string[] {
    return row.holds.split(' · ');
}

/** The page that opens the Library of a space. */
export function libraried(space: Space): string {
    return `${space}/library`;
}

/** The page of a file of a Library. */
export function paged(held: Shelf, row: Row): string {
    return `${libraried(held.space)}/${row.source}/${folder(held, row.folder)}/${row.name}`;
}

/** The page of a Machinefile of yours, in the Library of Machine. */
export function machinefiled(name: string): string {
    return `${libraried('machine')}/yours/machinefiles/${name}`;
}

/** What a Machinefile or a template asks for: an image, its packs, its plugins. */
export function made(name: string): Made {
    return MADE[name] ?? [name.includes('mac') ? MACOS : UBUNTU, [], []];
}

function quoted(value: string): string {
    return value.startsWith('@') ? `'${value}'` : value;
}

/** A list under its key, as a file writes it; nothing when it holds nothing. */
export function listed(key: string, values: readonly string[]): string[] {
    return values.length === 0 ? [] : [`${key}:`, ...values.map((value) => `  - ${quoted(value)}`)];
}

/** A Machinefile of the reference, as it is written, under the kind it is said to be. */
export function written(name: string, said = 'machinefile'): Written[] {
    const [image, packs, plugins] = made(name);
    return lines(
        [
            `kind: ${said}`,
            `image: ${quoted(image)}`,
            ...listed('packs', packs),
            ...listed('plugins', plugins),
            'resources: { cpus: 4, memory: 8G, disk: 64G }',
        ].join('\n'),
    );
}
