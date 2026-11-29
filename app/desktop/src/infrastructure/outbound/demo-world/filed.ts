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
    return FOLLOWED.map(([file]) => file).filter((file) => {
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
    const [, machine, colour] = FOLLOWED.find(([known]) => known === file) ?? ['', '', 'slate'];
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
    return row.folder === 0 && FOLLOWED.some(([known]) => known === row.name)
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
