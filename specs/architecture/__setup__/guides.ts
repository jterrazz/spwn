import type { Tree } from './tree.ts';

// value: where a person reads how Spwn is used: the first page, and every folder that holds a guide.
const roots = [
    'apps',
    'docs',
    'packages/core',
    'packages/extensions',
    'packages/native',
    'packages/primitives',
    'packages/ui',
    'store',
];

// value: what is no guide: a design not built yet, a record of its day, the extension that only shows how one is made,
// and what a tool installs or builds.
const unread = new Set([
    '__drafts__',
    '__fixtures__',
    'decisions',
    'dist',
    'example',
    'node_modules',
    'target',
]);

// value: a command as a guide shows it, with its line.
export type Written = { readonly line: number; readonly shown: string };

function under(tree: Tree, folder: string): readonly string[] {
    return tree.files.list(folder).flatMap((entry) => {
        const path = `${folder}/${entry.name}`;
        if (entry.folder) {
            return unread.has(entry.name) ? [] : under(tree, path);
        }
        return entry.name.endsWith('.md') ? [path] : [];
    });
}

// value: the pages that tell a person how Spwn is used.
export function guidesOf(tree: Tree): readonly string[] {
    return ['README.md', ...roots.flatMap((root) => under(tree, root))];
}

const fence = /^[ \t]*```(?<lang>\w*)[^\n]*\n(?<body>[\s\S]*?)^[ \t]*```/gmu;
const typed = /(?:^|&&|\||;|\()[ \t]*(?:\$ )?spwn(?:-next)? (?<shown>[a-z](?:\\\n|[^\n|;)&#])*)/gmu;
const spanned = /(?<!\b(?:called|named)\s)`spwn(?:-next)? (?<shown>[a-z][^`]*)`/gu;
const shells = new Set(['bash', 'console', 'sh', 'shell']);

function found(text: string, form: RegExp, from: number, whole: string): readonly Written[] {
    return [...text.matchAll(form)].map((match) => ({
        line: whole.slice(0, from + match.index).split('\n').length,
        shown: (match.groups?.shown ?? '').replaceAll(/\\?\s+/gu, ' ').trim(),
    }));
}

// value: the commands of a page: each line of a shell example, a line cut by `\` read whole, and each one between
// backquotes, but for what a person called a thing of theirs. The name of a channel is left out.
export function writtenIn(text: string): readonly Written[] {
    const blocks = [...text.matchAll(fence)].flatMap(({ 0: whole, groups, index }) =>
        shells.has(groups?.lang ?? '')
            ? found(groups?.body ?? '', typed, index + whole.indexOf('\n') + 1, text)
            : [],
    );
    const prose = text.replaceAll(fence, (block) => block.replaceAll(/[^\n]/gu, ' '));
    return [...blocks, ...found(prose, spanned, 0, prose)].toSorted((a, b) => a.line - b.line);
}
