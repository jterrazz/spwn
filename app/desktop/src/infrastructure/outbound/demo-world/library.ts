import type { Asked, Space } from '../../../application/gateway/engine.ts';
import type {
    Action,
    Block,
    PageDocument,
    Panel,
    Twig,
} from '../../../application/page/document.ts';
import { badge, call, count, dotted, marked, quiet } from './cells.ts';
import { filed, PACKS, PLUGINS } from './filed.ts';
import { folder, found, libraried, named, ORDER, paged, SHELVES, SOURCES } from './shelves.ts';
import type { Row, Shelf, Source } from './shelves.ts';

//@@ shelves.ts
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

/** The machine that follows each Machinefile of the reference: its name and its colour. */
export const FOLLOWED: Readonly<Record<string, readonly [machine: string, colour: string]>> = {
    'agent-host': ['demo', 'teal'],
    'design-bench': ['macos-dev', 'purple'],
    'web-workstation': ['linux-dev', 'blue'],
};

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

//@@ filed.ts
import type {
    Action,
    Block,
    Cell,
    Panel,
    Part,
    Written,
} from '../../../application/page/document.ts';
import { badge, call, dotted, lines, marked, quiet } from './cells.ts';
import {
    folder,
    FOLLOWED,
    found,
    kind,
    listed,
    machinefiled,
    made,
    members,
    named,
    paged,
    SOURCES,
    written,
} from './shelves.ts';
import type { Row, Shelf } from './shelves.ts';

function chip(held: Shelf, at: number, name: string, said: boolean): Part {
    const row = found(held, at, name);
    return {
        kind: 'chip',
        label: name,
        mark: held.marks[at] ?? 'file',
        quiet: said,
        ...(row === undefined ? {} : { opens: paged(held, row) }),
    };
}

/** The folder of the packs and of the plugins of the Library of Machine, by its place. */
export const PACKS = 2;
export const PLUGINS = 3;
const IMAGES = 4;

function inside(held: Shelf, pack: string): string[] {
    const row = found(held, PACKS, pack);
    return row === undefined ? [] : members(row);
}

// invariant: a Machinefile uses an image it starts from, a pack it lists, and a plugin it lists or one of its packs
// invariant: holds; only the Machinefiles a machine follows are counted.
function users(held: Shelf, row: Row): string[] {
    const name = named(row);
    return Object.keys(FOLLOWED).filter((file) => {
        const [image, packs, plugins] = made(file);
        if (row.folder === IMAGES) {
            return image === name;
        }
        if (row.folder === PACKS) {
            return packs.includes(name);
        }
        return (
            row.folder === PLUGINS &&
            (plugins.includes(name) || packs.some((pack) => inside(held, pack).includes(name)))
        );
    });
}

function composed(held: Shelf, row: Row): Block[] {
    const title = 'What it holds';
    if (held.space === 'machine' && row.folder < PACKS) {
        const [image, packs, plugins] = made(row.name);
        return [
            {
                kind: 'holds',
                rows: [
                    { label: 'Image', parts: [chip(held, IMAGES, image, false)] },
                    ...packs.map((pack, at) => {
                        const parts: Part[] = [
                            chip(held, PACKS, pack, false),
                            { kind: 'word', text: 'holds' },
                            ...inside(held, pack).map((plugin) =>
                                chip(held, PLUGINS, plugin, true),
                            ),
                        ];
                        return { label: at === 0 ? 'Packs' : '', parts };
                    }),
                    ...(plugins.length === 0
                        ? []
                        : [
                              {
                                  label: 'Plugins',
                                  parts: plugins.map((plugin) =>
                                      chip(held, PLUGINS, plugin, false),
                                  ),
                              },
                          ]),
                ],
                title,
            },
        ];
    }
    const at = row.members;
    return at === undefined
        ? []
        : [
              {
                  kind: 'holds',
                  rows: [
                      {
                          label: held.folders[at] ?? '',
                          parts: members(row).map((member) => chip(held, at, member, false)),
                      },
                  ],
                  title,
              },
          ];
}

function follower(file: string): Cell {
    const [machine, colour] = FOLLOWED[file] ?? ['', 'slate'];
    return dotted(colour, machine);
}

function reached(held: Shelf, row: Row): Block[] {
    if (row.folder >= PACKS) {
        const files = users(held, row);
        const title = 'Used by';
        if (files.length === 0) {
            return [{ kind: 'words', text: 'No Machinefile asks for it.', title }];
        }
        return [
            {
                aside: {
                    kind: 'text',
                    quiet: true,
                    text: `an edit here reaches ${String(files.length)} machine${files.length > 1 ? 's' : ''} at the next apply`,
                },
                columns: ['Machinefile', 'Followed by', 'State'],
                kind: 'table',
                none: '',
                rows: files.map((file, at) => [
                    marked('file', file, machinefiled(file)),
                    follower(file),
                    at === 0 ? badge('ok', 'Applied') : badge('warn', 'Apply waits'),
                ]),
                title,
            },
        ];
    }
    return row.folder === 0 && FOLLOWED[row.name] !== undefined
        ? [
              {
                  columns: ['Machine', 'State'],
                  kind: 'table',
                  none: '',
                  rows: [[follower(row.name), badge('warn', '2 lines drifted')]],
                  title: 'Followed by',
              },
          ]
        : [];
}

function holders(held: Shelf, row: Row): Block[] {
    const name = named(row);
    const rows = held.rows.filter(
        (other) => other.members === row.folder && members(other).includes(name),
    );
    return rows.length === 0
        ? []
        : [
              {
                  columns: ['File', 'Kind'],
                  kind: 'table',
                  none: '',
                  rows: rows.map((other) => [
                      marked(held.marks[other.folder] ?? 'file', other.name, paged(held, other)),
                      quiet(kind(held, other.folder)),
                  ]),
                  title: 'Used by',
              },
          ];
}

function source(held: Shelf, row: Row): Written[] {
    if (held.space === 'machine' && row.folder < PACKS) {
        return written(row.name, kind(held, row.folder));
    }
    const said = [`kind: ${kind(held, row.folder)}`];
    return lines(
        (row.members === undefined
            ? [...said, `description: ${row.holds}`]
            : [...said, ...listed(folder(held, row.members), members(row))]
        ).join('\n'),
    );
}

function acted(held: Shelf, row: Row): Action[] {
    const name = named(row);
    const starts =
        held.space === 'machine' && row.folder < PACKS
            ? [
                  call('New machine', 'machines.create', {
                      arguments: { from: name },
                      weight: 'primary',
                  }),
              ]
            : [];
    return row.source === 'yours'
        ? [
              ...starts,
              call('Edit', 'library.edit', { target: name }),
              call('Publish', 'library.publish', { target: name }),
          ]
        : [...starts, call('Copy to Yours', 'library.copy', { target: name })];
}

function copied(row: Row): Block[] {
    return [
        {
            detail: `This file is yours now, under the bare name ${row.name}. One reference was edited to point at it; nothing else changed.`,
            kind: 'notice',
            title: `Copied from @spwn/${row.name}`,
            tone: 'ok',
        },
        {
            aside: { kind: 'text', quiet: true, text: 'machinefiles/agent-host.yaml' },
            kind: 'code',
            lines: [
                { change: 'plain', text: 'packs:' },
                { change: 'changed', text: `~  - '@spwn/${row.name}'    before` },
                { change: 'added', text: `+  - ${row.name}             after` },
            ],
            title: 'The reference that changed',
        },
    ];
}

function sealed(row: Row): Block[] {
    return row.source === 'yours'
        ? []
        : [
              {
                  detail: `A file of @${row.source} is never changed in place, and nothing replaces it by its name. Copy it to Yours, then point a reference at the copy.`,
                  kind: 'notice',
                  title: 'Read only',
                  tone: 'busy',
              },
          ];
}

function raised(word: string): string {
    return word.slice(0, 1).toUpperCase() + word.slice(1);
}

/** A file of a Library, as it is opened beside its tree: `fresh` when a copy has just made it. */
export function filed(held: Shelf, row: Row, fresh: boolean): Panel {
    const said =
        held.space === 'machine' && row.folder === PACKS ? 'plugin pack' : kind(held, row.folder);
    return {
        actions: acted(held, row),
        blocks: [
            ...(fresh ? copied(row) : sealed(row)),
            ...composed(held, row),
            ...(held.space === 'machine' ? reached(held, row) : holders(held, row)),
            {
                aside: { kind: 'badge', text: 'Valid', tone: 'ok' },
                kind: 'code',
                lines: source(held, row),
                title: `${folder(held, row.folder)}/${row.name}.yaml`,
            },
        ],
        label: row.name,
        mark: held.marks[row.folder] ?? 'file',
        says: `${raised(said)} · ${named(row)} · ${SOURCES[row.source][0]}`,
    };
}

//@@ -
function changed(held: Shelf): Block[] {
    const reaching = (at: number, name: string): string | undefined => {
        const row = found(held, at, name);
        return row === undefined ? undefined : paged(held, row);
    };
    return [
        {
            detail: 'A machine changes only when you pull, then apply.',
            kind: 'notice',
            title: '3 changes since your last pull, 2 days ago',
            tone: 'busy',
        },
        {
            columns: ['File', 'Change', 'Reaches'],
            kind: 'table',
            none: '',
            rows: [
                [
                    marked(
                        'pack',
                        'packs/remote-access.yaml',
                        reaching(PACKS, '@studio/remote-access'),
                    ),
                    badge('warn', 'Changed'),
                    dotted('blue', 'linux-dev'),
                ],
                [
                    marked(
                        'template',
                        'templates/agent-bench.yaml',
                        reaching(1, '@studio/agent-bench'),
                    ),
                    badge('warn', 'Changed'),
                    quiet('nothing yet'),
                ],
                [
                    marked(
                        'plugin',
                        'plugins/starship.yaml',
                        reaching(PLUGINS, '@studio/starship'),
                    ),
                    badge('ok', 'New'),
                    quiet('nothing yet'),
                ],
            ],
            title: 'What changed',
        },
    ];
}

const FROM: Readonly<Record<Source, string>> = {
    spwn: 'Spwn itself',
    studio: 'a git repo',
    yours: 'this Mac',
};

function sourced(held: Shelf, at: Source): Panel {
    const actions: Readonly<Record<Source, Action[]>> = {
        spwn: [],
        studio: [
            call('Pull 3 changes', 'sources.update', { target: 'studio', weight: 'primary' }),
            call('Stop following', 'sources.remove', {
                asks: {
                    detail: 'Its files leave your Library. A machine that follows one keeps what it has until its next apply.',
                    kind: 'yes',
                    label: 'Stop following',
                    title: 'Stop following @studio?',
                },
                target: 'studio',
                weight: 'danger',
            }),
        ],
        yours: [
            call('Publish', 'library.publish', { weight: 'primary' }),
            call('Reveal in Finder', 'library.reveal'),
        ],
    };
    return {
        actions: actions[at],
        badge: { text: SOURCES[at][0], tone: 'plain' },
        blocks: [
            ...(at === 'studio' && held.space === 'machine' ? changed(held) : []),
            {
                facts: [
                    {
                        label: 'Files',
                        value: {
                            amount: count(held.rows.filter((row) => row.source === at).length),
                            kind: 'amount',
                        },
                    },
                    {
                        label: 'Written as',
                        value: quiet(at === 'yours' ? 'a bare name' : `@${at}/name`),
                    },
                    { label: 'Comes from', value: quiet(FROM[at]) },
                ],
                kind: 'facts',
                title: 'Facts',
            },
        ],
        label: at === 'yours' ? at : `@${at}`,
        mark: 'folder',
        says: SOURCES[at][1],
    };
}

type Open = { readonly row: Row | undefined; readonly source: Source | undefined };

// invariant: a folder is unfolded when something is sought, when it holds the file that is open, or when it is the
// invariant: one last unfolded; a source that no file sought is in lists nothing, itself included.
function tree(held: Shelf, asked: Asked, open: Open): Twig[] {
    const sought = (asked.sought ?? '').toLowerCase();
    const left = held.rows.filter(
        (row) => sought === '' || `${row.name} ${row.holds}`.toLowerCase().includes(sought),
    );
    return ORDER.flatMap((at): Twig[] => {
        const here = left.filter((row) => row.source === at);
        if (here.length === 0) {
            return [];
        }
        const urgent = at === 'studio' && held.space === 'machine' && sought === '';
        return [
            {
                current: open.source === at,
                deep: 0,
                id: at,
                label: at === 'yours' ? at : `@${at}`,
                page: `${libraried(held.space)}/${at}`,
                small: SOURCES[at][0],
                ...(urgent ? { note: { amount: count(3, { things: 'changed' }), urgent } } : {}),
            },
            ...held.folders.flatMap((_name, place): Twig[] => {
                const files = here.filter((row) => row.folder === place);
                const id = `${at}/${folder(held, place)}`;
                const unfolded =
                    sought !== '' ||
                    (open.row?.source === at && open.row.folder === place) ||
                    asked.unfolded === id;
                return files.length === 0
                    ? []
                    : [
                          {
                              current: false,
                              deep: 1,
                              id,
                              label: `${folder(held, place)}/`,
                              note: { amount: count(files.length), urgent: false },
                              unfolded,
                          },
                          ...(unfolded
                              ? files.map((row): Twig => ({
                                    current: row === open.row,
                                    deep: 2,
                                    id: paged(held, row),
                                    label: row.name,
                                    page: paged(held, row),
                                }))
                              : []),
                      ];
            }),
        ];
    });
}

function opened(held: Shelf, page: string): Open | undefined {
    const [at, ...rest] = page
        .slice(libraried(held.space).length)
        .split('/')
        .filter((part) => part !== '');
    if (at === undefined) {
        return { row: held.rows[0], source: undefined };
    }
    const from = ORDER.find((known) => known === at);
    if (from === undefined) {
        return undefined;
    }
    if (rest.length === 0) {
        return { row: undefined, source: from };
    }
    const row = held.rows.find((known) => paged(held, known) === page);
    return row === undefined ? undefined : { row, source: undefined };
}

/** The page a copy of a file to Yours makes: the file of yours of the same folder and name, when there is one. */
export function twin(space: Space, name: string): string | undefined {
    const held = SHELVES[space];
    const from = held.rows.find((row) => named(row) === name && row.source !== 'yours');
    const copy = held.rows.find(
        (row) => row.source === 'yours' && row.folder === from?.folder && row.name === from.name,
    );
    return copy === undefined ? undefined : paged(held, copy);
}

/**
 * The Library of a space, as the reference draws it: its tree of files, under what is sought in it, beside the file
 * or the source that `page` opens, the first file when it names none. `fresh` says the pages just made by a copy.
 * A page that names no file of it has no document.
 */
export function library(
    space: Space,
    page: string,
    asked: Asked,
    fresh: ReadonlySet<string>,
): PageDocument | undefined {
    const held = SHELVES[space];
    const open = opened(held, page);
    if (open === undefined) {
        return undefined;
    }
    const beside =
        open.source === undefined
            ? open.row === undefined
                ? undefined
                : filed(held, open.row, fresh.has(page))
            : sourced(held, open.source);
    if (beside === undefined) {
        return undefined;
    }
    return {
        actions: [
            call('New file', 'library.new', { weight: 'primary' }),
            call('Add a source', 'sources.add'),
        ],
        blocks: [
            {
                beside,
                kind: 'browser',
                none: 'No file has that name, and none holds it.',
                rows: tree(held, asked, open),
                sought: { label: 'Find a file', text: asked.sought ?? '' },
            },
        ],
        none: 'A file appears here as soon as one is written.',
        says: 'A bare name is a file of yours, @spwn/name ships with Spwn, @source/name is shared',
    };
}
