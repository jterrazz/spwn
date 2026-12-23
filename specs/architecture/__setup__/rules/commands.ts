import ts from 'typescript';

import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the folders whose sentences a person reads from the engine or the command line.
const says = ['app/cli/', 'core/'];

// value: what stands in a sentence for a value written as it runs.
const hole = '\u0000';

// value: a command of the program that is one word, shown alone: `open` at a terminal of a Mac is macOS's own.
const single = new Set(['doctor', 'open']);

// value: the words of a string or of a whole template, each value it is given left as a hole.
function wordsOf(node: ts.Node): string {
    if (ts.isStringLiteralLike(node)) {
        return node.text;
    }
    return ts.isTemplateExpression(node)
        ? [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(hole)
        : '';
}

// value: whether a string is a word of a declared failure, `new Mode({ … })`, which a contract holds.
function isDeclared(node: ts.Node): boolean {
    for (let up = node; !ts.isSourceFile(up); up = up.parent) {
        if (
            ts.isNewExpression(up) &&
            ts.isIdentifier(up.expression) &&
            up.expression.text === 'Mode'
        ) {
            return true;
        }
    }
    return false;
}

// value: the commands a sentence shows between backquotes with no program before them.
function bareIn(text: string, commands: ReadonlySet<string>): readonly string[] {
    return text
        .split('`')
        .filter((_, index) => index % 2 === 1)
        .flatMap((shown) => {
            const [noun = '', verb = ''] = shown.split(' ');
            const command = `${noun} ${verb}`;
            return commands.has(command) || single.has(shown) ? [command.trim()] : [];
        });
}

function commandsOf(tree: Tree): ReadonlySet<string> {
    return new Set(
        [...tree.bricks.values()].flatMap((brick) =>
            brick.publishes.map((call) => call.replace('.', ' ')),
        ),
    );
}

// invariant: a sentence the engine or the command line writes as it runs shows a command of Spwn with its program, so
// it works typed as it is read. The words a contract declares are read beside the call they are of, and are left out.
export const shownWhole: Rule = {
    check: (tree) => {
        const commands = commandsOf(tree);
        return productFiles(tree)
            .filter((file) => says.some((folder) => file.startsWith(folder)))
            .filter((file) => !file.includes('/contract/'))
            .flatMap((file) =>
                nodesOf(sourceOf(tree, file)).flatMap((node) =>
                    bareIn(wordsOf(node), commands)
                        .filter(() => !isDeclared(node))
                        .map(
                            (command) =>
                                `${file}: line ${String(lineOf(node))} shows \`${command}\` without its program, so it does not work as it is read: write \${program} before it`,
                        ),
                ),
            );
    },
    id: 'I-39',
    name: 'a command shown is shown with its program',
    protects:
        "a person types a command as a sentence shows it: without its program it is no command of a shell, or another's, as `open` is macOS's",
};
