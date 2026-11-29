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
