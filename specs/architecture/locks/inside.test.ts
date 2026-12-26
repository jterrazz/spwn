import { fileURLToPath } from 'node:url';
import ts from 'typescript';

import { filesOnDisk } from '../../__setup__/files.ts';
import { lineOf, nodesOf, productFiles, sourceOf } from '../__setup__/syntax.ts';
import { load } from '../__setup__/tree.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

// value: the act's own context a step of a guest is begun on, and the step; none for a call that begins no step.
function begun(call: ts.CallExpression): undefined | { act: string; step: ts.Expression } {
    const step = call.arguments.at(-1);
    const { expression } = call;
    const opened = ts.isCallExpression(expression) ? expression : call;
    const named = ts.isPropertyAccessExpression(opened.expression)
        ? opened.expression.name.text
        : opened.expression.getText();
    const [act] = opened.arguments;
    const begins =
        opened === call ? named === 'aside' || named === 'asking' : named === 'steppingOf';
    return begins && step !== undefined && act !== undefined && ts.isIdentifier(act)
        ? { act: act.text, step }
        : undefined;
}

// value: each step of a source that asks with the context of its act, by its line.
function askedOutside(source: ts.SourceFile): readonly string[] {
    return nodesOf(source).flatMap((node) => {
        const found = ts.isCallExpression(node) ? begun(node) : undefined;
        if (found === undefined || !ts.isArrowFunction(found.step)) {
            return [];
        }
        const { act, step } = found;
        const outside = (part: ts.Node): boolean =>
            (ts.isIdentifier(part) && part.text === act) ||
            (ts.forEachChild(part, (child) => outside(child) || undefined) ?? false);
        return outside(step) ? [`${source.fileName}:${lineOf(node)}`] : [];
    });
}

describe('inside', () => {
    // invariant: a step that asks its guest with the context of its act waits for its own end, so the act never ends.
    test('what a step asks of a guest is asked with the context the step is handed', () => {
        // Given - every file of the product
        const tree = load(filesOnDisk(root));

        // When - each step of a guest is read
        const outside = productFiles(tree).flatMap((file) => askedOutside(sourceOf(tree, file)));

        // Then - none asks with the context of its act
        expect(outside).toStrictEqual([]);
    });

    test.each([
        ['steppingOf(context)(async () => await stop(context));', ['a.ts:1']],
        ['aside(ran, machine, async (inside) => await run(ran, inside));', ['a.ts:1']],
        ['this.changing.asking(context, async () => {\n    await hand(context);\n});', ['a.ts:1']],
        ['steppingOf(context)(async (inside) => await stop(inside));', []],
        ['changed.asking(name, seen);', []],
    ])('a step is read as it is written: %s', (written, told) => {
        // Given - a source that begins a step
        const source = ts.createSourceFile('a.ts', written, ts.ScriptTarget.Latest, true);

        // When - it is read
        const outside = askedOutside(source);

        // Then - the step that asks with the context of its act is told, and no other
        expect(outside).toStrictEqual(told);
    });
});
