import {
    ask,
    browser,
    code,
    document,
    named,
    notice,
    panel,
    sought,
    strict,
    table,
    text,
    twig,
    words,
    written,
} from '@spwn/core/extension';
import type { Block, Document, Panel, Twig } from '@spwn/core/extension';
import type { Router } from '@spwn/core/kernel/call/call';
import { ask as asked } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';
import { add, copy, create, list, show, shown, source } from '@spwn/primitives/library';
import type { Shown, Tree } from '@spwn/primitives/library';

// value: the Library as its page reads it: every source as `library list` answers them, and the file open beside
// them, as `library show` answers it, none when the Library holds no file.
type Opened = { readonly opened: readonly Shown[]; readonly sources: Tree['sources'] };

const opened = wire.document('Opened', {
    sources: wire.list(source),
    opened: wire.list(shown),
});

// value: the page every file of the Library opens under, the Machine space's own page of it.
const libraryPlace = 'machine/library';

// value: the kinds of the Library in the order the demo shelves them, each with the mark its files are drawn by.
const shelved: readonly (readonly [kind: string, mark: string])[] = [
    ['machinefile', 'file'],
    ['template', 'template'],
    ['pack', 'pack'],
    ['plugin', 'plugin'],
    ['image', 'image'],
];

function markOf(kind: string): string {
    return shelved.find(([one]) => one === kind)?.[1] ?? 'file';
}

function sourceRank(name: string): number {
    if (name === 'yours') {
        return 0;
    }
    return name === 'spwn' ? 2 : 1;
}

function kindRank(kind: string): number {
    return shelved.findIndex(([each]) => each === kind);
}

// value: the sources in the order the demo shelves them: yours, each shared source, then what Spwn ships.
function ordered(sources: Tree['sources']): Tree['sources'] {
    return sources.toSorted((a, b) => sourceRank(a.source) - sourceRank(b.source));
}

function kindsOf(one: Tree['sources'][number]): Tree['sources'][number]['kinds'] {
    return one.kinds.toSorted((a, b) => kindRank(a.kind) - kindRank(b.kind));
}

function baseOf(name: string): string {
    return name.split('/').at(-1) ?? name;
}

function paged(from: string, kind: string, name: string): string {
    return `${libraryPlace}/${from}/${kind}/${baseOf(name)}`;
}

function labelOf(from: string): string {
    return from === 'yours' ? from : `@${from}`;
}

function shortOf(from: string): string {
    if (from === 'yours') {
        return 'your folder';
    }
    return from === 'spwn' ? 'built in' : 'shared';
}

function raised(word: string): string {
    return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
}

// invariant: the Library opens the file of the source, the kind and the name its page holds past its own, the first file
// of the tree, in the order it is drawn, when it holds none, and no file for a name the tree does not hold.
export function openedFile(sources: Tree['sources'], path: string): string | undefined {
    const files = ordered(sources).flatMap((one) =>
        kindsOf(one).flatMap((kind) =>
            kind.files.map((file) => [one.source, kind.kind, file.name] as const),
        ),
    );
    if (path === '') {
        return files[0]?.[2];
    }
    return files.find(([from, kind, name]) => `${from}/${kind}/${baseOf(name)}` === path)?.[2];
}

function rowsOf(sources: Tree['sources'], open: Shown | undefined): Twig[] {
    return ordered(sources).flatMap((one) => [
        twig({
            deep: 0,
            id: one.source,
            label: labelOf(one.source),
            small: one.unread === undefined ? shortOf(one.source) : 'cannot be read',
        }),
        ...kindsOf(one).flatMap((kind) => [
            twig({
                deep: 1,
                id: `${one.source}/${kind.kind}`,
                label: `${kind.kind}s/`,
                unfolded: true,
            }),
            ...kind.files.map((file) => {
                const page = paged(one.source, kind.kind, file.name);
                return twig({
                    current: file.name === open?.name,
                    deep: 2,
                    id: page,
                    label: baseOf(file.name),
                    page,
                });
            }),
        ]),
    ]);
}

// value: the page of a file the Library holds, by its name, and its kind; none for a name the tree does not hold.
function placeOf(sources: Tree['sources'], name: string): readonly [string, string] | undefined {
    for (const one of sources) {
        for (const kind of one.kinds) {
            if (kind.files.some((file) => file.name === name)) {
                return [paged(one.source, kind.kind, name), kind.kind];
            }
        }
    }
    return undefined;
}

function usedBy(sources: Tree['sources'], open: Shown): Block {
    const title = 'Used by';
    if (open.usedBy.length === 0) {
        return words({ text: 'No file of the Library names it.', title });
    }
    return table({
        columns: ['File', 'Kind'],
        none: 'No file of the Library names it.',
        rows: open.usedBy.map((name) => {
            const place = placeOf(sources, name);
            return [
                named({
                    label: name,
                    mark: markOf(place?.[1] ?? ''),
                    ...(place === undefined ? {} : { opens: place[0] }),
                }),
                text({ quiet: true, text: place?.[1] ?? '' }),
            ];
        }),
        title,
    });
}

// invariant: a file that is not the owner's is read only, said so, and offers its copy to the owner's, the call the
// Library makes and that writes a new file of his; a file of his offers no act here.
function filed(sources: Tree['sources'], open: Shown): Panel {
    const mine = open.source === 'yours';
    return panel({
        actions: mine
            ? []
            : [
                  ask({
                      call: copy.name,
                      label: 'Copy to Yours',
                      target: open.name,
                      weight: 'primary',
                  }),
              ],
        blocks: [
            ...(mine
                ? []
                : [
                      notice({
                          detail: `A file of ${labelOf(open.source)} is never changed in place, and nothing replaces it by its name. Copy it to Yours, then point a reference at the copy.`,
                          title: 'Read only',
                          tone: 'busy',
                      }),
                  ]),
            usedBy(sources, open),
            code({
                lines: open.text
                    .replace(/\n$/u, '')
                    .split('\n')
                    .map((line) => written({ change: 'plain', text: line })),
                title: `${open.kind}s/${baseOf(open.path)}`,
            }),
        ],
        label: baseOf(open.name),
        mark: markOf(open.kind),
        says: `${raised(open.kind)} · ${open.name} · ${shortOf(open.source)}`,
    });
}

// invariant: the Library's page is headed as the demo heads it, by New file and Add a source, the calls the Library
// answers; each types two inputs, which no sheet of a face types yet, so each is drawn waiting for its sheet and takes
// no press.
const headed = [
    ask({
        call: create.name,
        label: 'New file',
        waits: 'Waits for the sheet that picks the kind of the file and types its name.',
        weight: 'primary',
    }),
    ask({
        call: add.name,
        label: 'Add a source',
        waits: 'Waits for the sheet that types the name of the source and its git address.',
        weight: 'plain',
    }),
];

// value: the page the Library is read as, once for the whole Machine space (QA-REAL part 3, R6; the demo-parity audit,
// D6): the tree of every file of every source, as `library list` answers them, beside the file its page names under
// it, as `library show` answers it, read only and with its text; a file that is not the owner's offers its copy to his.
export const libraryPage = {
    acts: [copy.name, create.name, add.name],
    answer: async (context: Context, peers: Router, path: string): Promise<Opened> => {
        const read = await asked(context, peers, list, { kind: '', source: '' });
        const name = openedFile(read.sources, path);
        if (name === undefined && path !== '') {
            return { opened: [], sources: read.sources };
        }
        const open = name === undefined ? [] : [await asked(context, peers, show, { name })];
        return { opened: open, sources: read.sources };
    },
    blocks: (answer: string): Document => {
        const read = strict(answer, opened);
        const [open] = read.opened;
        return document({
            actions: headed,
            blocks: [
                browser({
                    beside: open === undefined ? panel() : filed(read.sources, open),
                    none: 'No file has that name, and none holds it.',
                    rows: rowsOf(read.sources, open),
                    sought: sought({ label: 'Find a file' }),
                }),
            ],
            none: 'A file appears here as soon as one is written.',
            says: 'A bare name is a file of yours, @spwn/name ships with Spwn, @source/name is shared',
        });
    },
    group: '',
    id: 'library',
    mark: 'shapes',
    opens: true,
    order: 2,
    pattern: 'document',
    space: 'machine',
    title: 'Library',
};
