import { fieldOf, listOf, parsed, textOf } from '../fields.ts';
import { brickPaths, isScript, walk } from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';
import { pagesOf } from './iconed.ts';

// value: the six patterns a page is laid out in; the folder a coded body is written in.
const pagePatterns = ['dashboard', 'table', 'object', 'gallery', 'document', 'settings'];

const bodies = 'display';

// value: a file written by a generator, which no page names: the contract of a unit's bodies, and a `.generated.` file.
function generated(file: string): boolean {
    return file.endsWith(`/${bodies}/contract.ts`) || file.includes('.generated.');
}

function countOf(value: unknown): number {
    return Array.isArray(value) ? value.length : 0;
}

function pageWrong(
    page: Readonly<Record<string, unknown>>,
    tree: Tree,
    brick: string,
    calls: readonly string[],
): string | undefined {
    const at = `${brick}/extension.yaml`;
    const id = textOf(page.id);
    const code = textOf(page.code);
    const blocks = page.blocks === true;
    if (!pagePatterns.includes(textOf(page.pattern))) {
        return `${at}: the page ${id} is laid out in "${textOf(page.pattern)}", which is none of [${pagePatterns.join(' ')}]`;
    }
    if (!calls.includes(textOf(page.call))) {
        return `${at}: the page ${id} is answered by "${textOf(page.call)}", which is no call the extension gives`;
    }
    if (blocks && code !== '') {
        return `${at}: the page ${id} is blocks and code together: its body has one author`;
    }
    if (!blocks && code === '') {
        return `${at}: the page ${id} is neither blocks nor code: nothing draws its body`;
    }
    return code !== '' && tree.files.read(`${brick}/${bodies}/${code}.ts`) === undefined
        ? `${at}: the page ${id} is drawn by the code ${code}, and ${bodies}/${code}.ts is not there`
        : undefined;
}

// value: what the pages of a living extension say wrong, and the bodies they name.
function pagesWrong(
    tree: Tree,
    brick: string,
): { readonly codes: readonly string[]; readonly said: readonly string[] } {
    const fields = parsed(tree.files.read(`${brick}/extension.yaml`)) ?? {};
    if (textOf(fields.status) !== 'living') {
        return { codes: [], said: [] };
    }
    const calls = listOf(fields.calls);
    const seen = new Set<string>();
    const codes: string[] = [];
    const said: string[] = [];
    for (const page of pagesOf(tree, brick)) {
        const id = textOf(page.id);
        const wrong = seen.has(id)
            ? `${brick}/extension.yaml: gives the page ${id} twice`
            : pageWrong(page, tree, brick, calls);
        if (wrong !== undefined) {
            said.push(wrong);
        }
        seen.add(id);
        if (textOf(page.code) !== '') {
            codes.push(textOf(page.code));
        }
    }
    return { codes, said };
}

// invariant: a page is blocks or code, never both and never a tab. A unit says neither `tabs` nor `glances`; a page a
// living extension gives says one of the six patterns, a call the extension gives, and who draws its body: blocks, or
// code, by the file of `display/` it names. A body of `display/` no page of its unit names is refused.
export const paged: Rule = {
    check(tree) {
        return brickPaths(tree).flatMap((brick) => {
            const extension = tree.bricks.get(brick)?.extension === true;
            const declaration = extension
                ? `${brick}/extension.yaml`
                : `${brick}/${tree.bricks.get(brick)?.declaration ?? ''}`;
            const fields = parsed(tree.files.read(declaration)) ?? {};
            const published = fieldOf(fields, 'publishes');
            const retired =
                countOf(fieldOf(published, 'tabs')) +
                countOf(fieldOf(published, 'glances')) +
                (extension ? countOf(fields.tabs) + countOf(fields.glances) : 0);
            const pages = extension
                ? pagesWrong(tree, brick)
                : { codes: listOf(fieldOf(published, 'pages')), said: [] };
            const unnamed = walk(tree, `${brick}/${bodies}`, isScript)
                .filter((file) => {
                    const name = file.slice(file.lastIndexOf('/') + 1).replace(/\.[^.]+$/u, '');
                    return (
                        !generated(file) && !file.includes('.test.') && !pages.codes.includes(name)
                    );
                })
                .map(
                    (file) =>
                        `${file}: a body no page of its unit names: a coded page is declared, and a page of blocks holds no TypeScript`,
                );
            return [
                ...pages.said,
                ...(retired > 0
                    ? [
                          `${declaration}: says \`tabs\` or \`glances\`: a page replaced both, and says who draws its body`,
                      ]
                    : []),
                ...unnamed,
            ];
        });
    },
    id: 'P-01',
    name: 'a page is blocks or code',
    protects:
        'a page says who draws its body, and no unit says a tab: blocks by default, or the code of one named file of `display/`; a body no page names is refused',
};
