import ts from 'typescript';

import { fieldOf, parsed, textOf } from '../fields.ts';
import { guidesOf, writtenIn } from '../guides.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { isAct, says } from './commands.ts';

// value: the page of every command, generated from the calls and held to them by its own test.
const page = 'docs/reference/commands.md';

// value: the commands of the command line, where alone those of a developer are written.
const developer = 'apps/cli/commands.yaml';

// value: what stands in a sentence for a value written as it runs.
const hole = '\u0000';

// value: the options every command reads, which the page leaves out of its tables.
const everywhere = ['--json', '--help'];

// value: what is known of a command: where it is written; the options it reads, none for a group; whether it takes a
// word after its name; and whether what it takes is another program's.
type Row = {
    readonly from: string;
    readonly hands: boolean;
    readonly options: ReadonlySet<string> | undefined;
    readonly takes: boolean;
};

type Rows = ReadonlyMap<string, Row>;

const quoted = /`(?<said>[^`]+)`/gu;
// value: what a person called a thing of theirs, which may read as a command and is none.
const theirs = /(?<!\bcommand )\b(?:called|named) `[^`]+`/gu;
const option = /(?<![\w-])--?[a-z][a-z-]*/gu;

function quotedIn(text: string): readonly string[] {
    return [...text.matchAll(quoted)].map(({ groups }) => groups?.said ?? '');
}

// value: each spelling of a command on the page, and its call as words, with what its row says.
function rowsOf(text: string): readonly (readonly [string, Row])[] {
    return text
        .split('\n')
        .filter((line) => line.startsWith('| `spwn '))
        .flatMap((line) => {
            const [, names = '', call = '', , takes = '', options = ''] = line.split('|');
            const row = {
                from: page,
                hands: takes.includes('<command...>'),
                options:
                    takes.trim() === 'Closed'
                        ? undefined
                        : new Set([...everywhere, ...(options.match(option) ?? [])]),
                takes: takes.trim() !== '',
            };
            const spelled = [...quotedIn(names), ...quotedIn(call).map((one) => `spwn ${one}`)];
            return spelled.map(
                (name) => [name.replace('spwn ', '').replace('.', ' '), row] as const,
            );
        });
}

// value: a call of the engine a developer types, whose options its contract declares: read from the usage its brick's
// generated guide prints, and known by its name alone where no guide prints one.
function guided(tree: Tree, name: string): Row {
    const from = `packages/core/engine/${name.split(' ')[0] ?? ''}/skill/SKILL.md`;
    const usage = (tree.files.read(from) ?? '')
        .split('\n')
        .find((one) => one.startsWith('Usage: ') && one.includes(` ${name} `));
    const options =
        usage === undefined ? undefined : new Set([...everywhere, ...(usage.match(option) ?? [])]);
    return { from, hands: false, options, takes: usage?.includes(`${name} <`) === true };
}

// value: a command the command line lists for a developer, which the page leaves out, with what is typed after it.
function typedOf(tree: Tree, command: unknown): readonly [string, Row] {
    const name = textOf(fieldOf(command, 'name'));
    const inputs = fieldOf(command, 'inputs');
    if (inputs === undefined) {
        return [name, guided(tree, name)];
    }
    const typed = (Array.isArray(inputs) ? inputs : []).map((one: unknown) => ({
        as: textOf(fieldOf(one, 'as')),
        name: textOf(fieldOf(one, 'name')),
    }));
    const options = typed.filter(({ as }) => as !== 'argument').map((one) => `--${one.name}`);
    const row = {
        from: developer,
        hands: false,
        options: new Set([...everywhere, ...options]),
        takes: typed.some(({ as }) => as === 'argument'),
    };
    return [name, row];
}

// value: every command a person can type: those of the page, those of a developer, and the group of each, which shows
// its help.
function known(tree: Tree): Rows {
    const listed = fieldOf(parsed(tree.files.read(developer)), 'commands');
    const blank = { from: page, hands: false, options: undefined, takes: false };
    const typed = (Array.isArray(listed) ? listed : [])
        .filter((one: unknown) => textOf(fieldOf(one, 'group')) === 'developer')
        .map((one: unknown) => typedOf(tree, one));
    const rows = [...typed, ...rowsOf(tree.files.read(page) ?? '')];
    const groups = rows.map(([name]) => [name.split(' ')[0] ?? '', blank] as const);
    return new Map([...groups, ...rows]);
}

// value: every command a guide may show: those a person can type, and the calls the help leaves out, which a brick's own
// page tells a developer of.
function guidable(tree: Tree, rows: Rows): Rows {
    const hidden = fieldOf(parsed(tree.files.read(developer)), 'hidden');
    const calls = (Array.isArray(hidden) ? hidden : []).map((one: unknown) =>
        textOf(fieldOf(one, 'call')).replace('.', ' '),
    );
    const row = { from: developer, hands: false, options: undefined, takes: true };
    return new Map([...calls.map((name) => [name, row] as const), ...rows]);
}

function whole(node: ts.TemplateExpression): string {
    return [
        node.head.text,
        ...node.templateSpans.flatMap(({ expression, literal }) => [
            expression.getText() === 'program' ? 'spwn' : hole,
            literal.text,
        ]),
    ].join('');
}

// value: the words of a string or of a whole template, `${program}` as the release's name and any other value a hole.
function wordsOf(node: ts.Node): string {
    if (ts.isStringLiteralLike(node) || ts.isJsxText(node)) {
        return node.text;
    }
    return ts.isTemplateExpression(node) ? whole(node) : '';
}

// value: the commands a text shows, without their program: each between backquotes, and those of a row's act.
function shownIn(text: string, act: boolean): readonly string[] {
    return (act && !text.includes('`') ? [text] : quotedIn(text.replaceAll(theirs, '')))
        .flatMap((one) => one.split(' && '))
        .filter((one) => /^spwn [a-z]/u.test(one))
        .map((one) => one.slice('spwn '.length));
}

// value: the name some words open with, one the program answers to; a word after a group is no name of it.
function nameIn(first: string, second: string, rows: Rows): string | undefined {
    if (rows.has(`${first} ${second}`)) {
        return `${first} ${second}`;
    }
    const row = rows.get(first);
    return row?.takes === true || !/^[a-z]/u.test(second) ? row && first : undefined;
}

// value: the first option of a command its row does not read; none where the row hands its words to another program.
function strangeOf(own: string, row: Row | undefined): string | undefined {
    const judged = row?.hands === true ? undefined : row?.options;
    return own.match(option)?.find((flag) => judged?.has(flag) === false);
}

// value: what is wrong with a command as it is shown; nothing when a person can run it. What a value names is not
// judged, and neither is what is handed to another program.
function wrongWith(shown: string, rows: Rows): string | undefined {
    const [own = ''] = shown.split(' -- ');
    const [first = '', second = ''] = own
        .split(' ')
        .map((word) => (word.startsWith(hole) ? hole : (word.split(hole)[0] ?? '')));
    const name = nameIn(first, second, rows);
    if (name === undefined) {
        return `is no command of ${page}`;
    }
    const row = rows.get(name);
    const strange = second === hole ? undefined : strangeOf(own, row);
    return strange === undefined ? undefined : `has no option ${strange} of ${row?.from ?? page}`;
}

// value: what a text shows wrong, `act` when it is what a row gives a person to run.
function refused(at: string, text: string, rows: Rows, act = false): readonly string[] {
    return shownIn(text, act).flatMap((shown) => {
        const wrong = wrongWith(shown, rows);
        return wrong === undefined
            ? []
            : [
                  `${at} shows \`spwn ${shown.replaceAll(hole, '…')}\`, which ${wrong}: show one a person can run`,
              ];
    });
}

// value: the plugins of the store, whose checks say what to run.
function storeOf(tree: Tree): readonly string[] {
    return tree.files
        .list('store/machines/plugins')
        .filter(({ folder, name }) => !folder && name.endsWith('.yaml'))
        .map(({ name }) => `store/machines/plugins/${name}`);
}

// invariant: a command a sentence or a guide shows is one of the reference, with options it reads there, so a person
// who copies it is answered. A command a function composes from its parts is not seen.
export const shownExists: Rule = {
    check: (tree) => {
        const rows = known(tree);
        const written = productFiles(tree)
            .filter((file) => says.some((folder) => file.startsWith(folder)))
            .filter((file) => !file.includes('.generated.'))
            .flatMap((file) =>
                nodesOf(sourceOf(tree, file)).flatMap((node) => {
                    const text = wordsOf(node);
                    return text === ''
                        ? []
                        : refused(`${file}: line ${String(lineOf(node))}`, text, rows, isAct(node));
                }),
            );
        const stored = storeOf(tree).flatMap((file) =>
            (tree.files.read(file) ?? '')
                .split('\n')
                .flatMap((line, at) =>
                    line.includes('`')
                        ? refused(`${file}: line ${String(at + 1)}`, line, rows)
                        : [],
                ),
        );
        const guides = guidable(tree, rows);
        const told = guidesOf(tree)
            .filter((file) => file !== page)
            .flatMap((file) =>
                writtenIn(tree.files.read(file) ?? '').flatMap(({ line, shown }) =>
                    refused(`${file}: line ${String(line)}`, `spwn ${shown}`, guides, true),
                ),
            );
        return [...written, ...stored, ...told];
    },
    id: 'I-40',
    name: 'a command shown is one that exists',
    protects:
        'a person copies the command a sentence shows, and one that does not exist leaves them stuck',
};
