import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');

// value: the README of the drafts, from the repository's root, and the section its table stands under.
const readme = '__drafts__/README.md';
const section = '## The drafts';

// value: the words the last cell of every row says, the one fate of a draft.
const migrated = 'migrated later, into its zone';

const cells = 6;

// value: one row of the table: the draft, the line of the README it stands on, every path its files stand at now, and
// what its last cell says.
type Row = {
    readonly draft: string;
    readonly line: number;
    readonly migrated: string;
    readonly paths: readonly string[];
};

function exact(cell: string): string | undefined {
    return /^`(?<text>[^`]+)`$/u.exec(cell.trim())?.groups?.text;
}

function split(text: string): readonly string[] {
    return text
        .trim()
        .replace(/^\|/u, '')
        .replace(/\|$/u, '')
        .split('|')
        .map((cell) => cell.trim());
}

function rowOf(text: string, line: number): Row | string {
    const where = `${readme}:${String(line)}`;
    const said = split(text);
    if (said.length !== cells) {
        return `${where}: a row of ${String(said.length)} cells, where the table holds ${String(cells)}`;
    }
    const draft = exact(said[0] ?? '');
    const paths = (said[2] ?? '').split('<br>').map((one) => exact(one));
    if (draft === undefined) {
        return `${where}: the draft is written in backticks, alone in its cell`;
    }
    if (paths.some((one) => one === undefined)) {
        return `${where}: each path of the files now is written in backticks, several joined by <br>`;
    }
    return {
        draft,
        line,
        migrated: said[5] ?? '',
        paths: paths.flatMap((one) => (one === undefined ? [] : [one])),
    };
}

// invariant: a row is a line of the table under `## The drafts`, past its head and its rule; any other line is prose.
function rowsOf(text: string): {
    readonly refused: readonly string[];
    readonly rows: readonly Row[];
} {
    const rows: Row[] = [];
    const refused: string[] = [];
    let inside = false;
    let seen = 0;
    for (const [index, line] of text.split('\n').entries()) {
        if (line.startsWith('## ')) {
            inside = line.trim() === section;
            seen = 0;
        } else if (inside && line.startsWith('|')) {
            seen += 1;
            if (seen > 2) {
                const read = rowOf(line, index + 1);
                if (typeof read === 'string') {
                    refused.push(read);
                } else {
                    rows.push(read);
                }
            }
        }
    }
    return { refused, rows };
}

// invariant: the README holds the drafts present: every path a row names stands in the tree, every row says the one
// fate of a draft, no draft is written twice, and every file under `__drafts__/` but the README lies at or below a
// path a row names, so a draft is never moved in, or out, without its row.
function unheld(
    rows: readonly Row[],
    on: { readonly drafted: readonly string[]; readonly present: (path: string) => boolean },
): readonly string[] {
    const named = rows.flatMap((row) => row.paths);
    return [
        ...(rows.length === 0 ? [`${readme}: its table names no draft`] : []),
        ...rows.flatMap((row) => [
            ...row.paths
                .filter((path) => !on.present(path))
                .map(
                    (path) =>
                        `${readme}:${String(row.line)}: ${path} is no path of the tree: a row names where the files of its draft stand now`,
                ),
            ...(row.migrated === migrated
                ? []
                : [
                      `${readme}:${String(row.line)}: the draft ${row.draft} says "${row.migrated}", where every draft is "${migrated}"`,
                  ]),
            ...(rows.filter((one) => one.draft === row.draft).length > 1
                ? [`${readme}:${String(row.line)}: the draft ${row.draft} is written twice`]
                : []),
        ]),
        ...on.drafted
            .filter((file) => file !== readme)
            .filter((file) => !named.some((path) => file === path || file.startsWith(`${path}/`)))
            .map((file) => `${file}: no row of ${readme} names it`),
    ];
}

// value: a folder a run leaves, never a draft: a dot name, a `node_modules`, a build's `dist`.
function artefact(path: string): boolean {
    return path
        .split('/')
        .some((part) => part.startsWith('.') || part === 'node_modules' || part === 'dist');
}

// value: every file under `__drafts__/` but what a run left, by its path from the repository's root.
function drafted(): readonly string[] {
    return readdirSync(join(root, '__drafts__'), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => `${entry.parentPath.slice(root.length + 1)}/${entry.name}`)
        .filter((path) => !artefact(path));
}

const head = [
    '# Drafts',
    '',
    '## The drafts',
    '',
    '| Draft | What it is | Its files now | Imports | Last built at | Migrated |',
    '| --- | --- | --- | --- | --- | --- |',
];

describe('rows', () => {
    test('the README of the drafts names every draft present, each where its files stand now', () => {
        // Given - the README of the drafts and the files under __drafts__
        const read = rowsOf(readFileSync(join(root, readme), 'utf8'));

        // Then - every row is read, every path it names stands in the tree, and every file of the drafts has its row
        expect(read.refused).toStrictEqual([]);
        expect(
            unheld(read.rows, {
                drafted: drafted(),
                present: (path) => existsSync(join(root, path)),
            }),
        ).toStrictEqual([]);
        expect(read.rows.length).toBeGreaterThan(0);
    });

    test('a path the tree does not hold, a file no row names, another fate and a draft written twice are each refused', () => {
        // Given - the reader's attack: a row naming a path that is gone, a file moved into the drafts with no row, a row that says another fate, and one draft written twice
        const read = rowsOf(
            [
                ...head,
                `| \`packages/core/agent\` | x | \`__drafts__/outline/core/agent\`<br>\`core/gone\` | x | x | ${migrated} |`,
                '| `packages/core/os` | x | `__drafts__/outline/core/os` | x | x | ported now |',
                `| \`packages/core/os\` | x | \`__drafts__/outline/core/os\` | x | x | ${migrated} |`,
            ].join('\n'),
        );
        const present = new Set(['__drafts__/outline/core/agent', '__drafts__/outline/core/os']);

        // Then - each is named with its line, and nothing else
        expect(read.refused).toStrictEqual([]);
        expect(
            unheld(read.rows, {
                drafted: [
                    readme,
                    '__drafts__/outline/core/agent/README.md',
                    '__drafts__/outline/primitives/board/README.md',
                ],
                present: (path) => present.has(path),
            }),
        ).toStrictEqual([
            `${readme}:7: core/gone is no path of the tree: a row names where the files of its draft stand now`,
            `${readme}:8: the draft packages/core/os says "ported now", where every draft is "${migrated}"`,
            `${readme}:8: the draft packages/core/os is written twice`,
            `${readme}:9: the draft packages/core/os is written twice`,
            '__drafts__/outline/primitives/board/README.md: no row of __drafts__/README.md names it',
        ]);
    });

    test('a row of the wrong width, a draft or a path not in backticks, and a table with no row are each refused', () => {
        // Given - three rows each with one defect, then a README whose table is empty
        const read = rowsOf(
            [
                ...head,
                '| `packages/core/agent` | x | `packages/core/agent` | x | x |',
                `| packages/core/agent | x | \`packages/core/agent\` | x | x | ${migrated} |`,
                `| \`packages/core/agent\` | x | packages/core/agent | x | x | ${migrated} |`,
            ].join('\n'),
        );

        const empty = rowsOf(head.join('\n')).rows;

        // Then - each row is named with its line, and an empty table names no draft
        expect(read.refused).toStrictEqual([
            `${readme}:7: a row of 5 cells, where the table holds 6`,
            `${readme}:8: the draft is written in backticks, alone in its cell`,
            `${readme}:9: each path of the files now is written in backticks, several joined by <br>`,
        ]);
        expect(unheld(empty, { drafted: [], present: () => true })).toStrictEqual([
            `${readme}: its table names no draft`,
        ]);
    });
});
