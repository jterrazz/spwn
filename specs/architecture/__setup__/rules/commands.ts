import ts from 'typescript';

import { fieldOf, parsed, textOf } from '../fields.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the folders whose sentences a person reads: from the engine, the command line or the window.
export const says = [
    'apps/cli/',
    'apps/desktop/src/',
    'apps/engine/',
    'packages/core/',
    'packages/extensions/',
    'packages/primitives/',
];

// value: what stands in a sentence for a value written as it runs.
const hole = '\u0000';

// value: the commands a sentence can show: those of two words a brick publishes, and those of one word the command line
// adds, as `open`.
type Commands = { readonly one: ReadonlySet<string>; readonly two: ReadonlySet<string> };

// value: the words of a string, of a page's text or of a whole template, each value it is given left as a hole.
function wordsOf(node: ts.Node): string {
    if (ts.isStringLiteralLike(node) || ts.isJsxText(node)) {
        return node.text;
    }
    return ts.isTemplateExpression(node)
        ? [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(hole)
        : '';
}

// value: whether a node stands inside a declared failure, `new Mode({ … })`, or the question of a call.
function isDeclared(node: ts.Node): boolean {
    for (let up = node; !ts.isSourceFile(up); up = up.parent) {
        const mode =
            ts.isNewExpression(up) &&
            ts.isIdentifier(up.expression) &&
            up.expression.text === 'Mode';
        if (mode || (ts.isPropertyAssignment(up) && up.name.getText() === 'question')) {
            return true;
        }
    }
    return false;
}

// value: the command some words open with: two words a brick publishes, or one word shown alone or with its options.
function commandIn(shown: string, commands: Commands): string | undefined {
    const two = /^[a-z][a-z-]* [a-z][a-z-]*(?=$|[^a-z-])/u.exec(shown)?.[0] ?? '';
    const one = /^[a-z]+(?=$| --| <)/u.exec(shown)?.[0] ?? '';
    if (commands.two.has(two)) {
        return two;
    }
    return commands.one.has(one) ? one : undefined;
}

// value: whether a text is what a row gives a person to run or to do, its `fix` or its `repair`, written whole.
export function isAct(node: ts.Node): boolean {
    const { parent } = node;
    return ts.isPropertyAssignment(parent) && ['fix', 'repair'].includes(parent.name.getText());
}

// value: the commands a sentence shows between backquotes with no program before them.
function bareIn(text: string, commands: Commands): readonly string[] {
    return text
        .split('`')
        .filter((_, index) => index % 2 === 1)
        .flatMap((shown) => commandIn(shown, commands) ?? []);
}

// value: the command a row gives with no program before it, told from a sentence by its two words.
function actIn(node: ts.Node, text: string, commands: Commands): readonly string[] {
    const found = isAct(node) && !text.includes('`') ? commandIn(text, commands) : undefined;
    return found?.includes(' ') === true ? [found] : [];
}

// value: the commands a sentence shows after the name of the release, which only the release answers to.
function releasedIn(text: string, commands: Commands): readonly string[] {
    return [...text.matchAll(/(?:^|[\s`"'(])spwn (?<shown>[^`]*)/gu)].flatMap(
        (found) => commandIn(found.groups?.shown ?? '', commands) ?? [],
    );
}

function commandsOf(tree: Tree): Commands {
    const listed = fieldOf(parsed(tree.files.read('apps/cli/commands.yaml')), 'commands');
    const names = Array.isArray(listed)
        ? listed.map((one: unknown) => textOf(fieldOf(one, 'name')))
        : [];
    const published = [...tree.bricks.values()].flatMap((brick) =>
        brick.publishes.map((call) => call.replace('.', ' ')),
    );
    return {
        one: new Set(names.filter((name) => name !== '' && !name.includes(' '))),
        two: new Set([...published, ...names.filter((name) => name.includes(' '))]),
    };
}

// value: what a node of a file shows wrong: a declaration writes `spwn`, which whoever says it fills with the program
// that is running, and a sentence composed as it runs writes that program itself.
function wrongIn(file: string, node: ts.Node, commands: Commands): readonly string[] {
    const text = wordsOf(node);
    if (text === '') {
        return [];
    }
    const at = `${file}: line ${String(lineOf(node))} shows`;
    const declared = file.includes('/contract/') || isDeclared(node);
    const bare = [...bareIn(text, commands), ...actIn(node, text, commands)].map(
        (command) =>
            `${at} \`${command}\` without its program, so it does not work as it is read: write ${declared ? 'spwn' : `\${program}`} before it`,
    );
    const released = declared ? [] : releasedIn(text, commands);
    return [
        ...bare,
        ...released.map(
            (command) =>
                `${at} \`spwn ${command}\` whatever program is running, so it does not work as another build says it: write \${program} for spwn`,
        ),
    ];
}

// invariant: a sentence a person reads shows a command of Spwn with the program that is running, so it works typed as
// it is read, in the terminal, in the window and on a build of development.
export const shownWhole: Rule = {
    check: (tree) => {
        const commands = commandsOf(tree);
        return productFiles(tree)
            .filter((file) => says.some((folder) => file.startsWith(folder)))
            .filter((file) => !file.includes('.generated.'))
            .flatMap((file) =>
                nodesOf(sourceOf(tree, file)).flatMap((node) => wrongIn(file, node, commands)),
            );
    },
    id: 'I-39',
    name: 'a command shown is shown with its program',
    protects:
        "a person types a command as a sentence shows it: without its program it is no command of a shell, or another's, as `open` is macOS's",
};
