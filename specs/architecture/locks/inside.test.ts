import { fileURLToPath } from 'node:url';
import ts from 'typescript';

import { filesOnDisk } from '../../__setup__/files.ts';
import { lineOf, nodesOf, productFiles, sourceOf } from '../__setup__/syntax.ts';
import { load } from '../__setup__/tree.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

// value: the act's own context a step of a guest is begun on, as it is written, and the step; none for a call that begins
// no step.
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
    return begins && step !== undefined && act !== undefined && isNamed(act)
        ? { act: act.getText(), step }
        : undefined;
}

// value: whether an expression names a thing: `context`, or `ran.context`.
function isNamed(node: ts.Node): boolean {
    return ts.isIdentifier(node) || ts.isPropertyAccessExpression(node);
}

// value: every constant of a source given a value, by its name.
function constantsOf(
    source: ts.SourceFile,
): readonly (readonly [name: string, is: ts.Expression])[] {
    return nodesOf(source).flatMap((node) =>
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.initializer !== undefined
            ? [[node.name.text, node.initializer] as const]
            : [],
    );
}

// value: each step of a source that asks with the context of its act, by its line: named as the act names it, or by a
// constant of the file that is that context, in a function written there or a constant of the file that is one.
// invariant: what this reads by its words it cannot follow further. It never sees a context the act derived from its own
// (`asReading(context)`) or took out of an object, a method handed as a step, nor a function outside the step that
// closes over the act's context. A guest asked by any of those waits for the act's own loan, and `apart.test.ts` of the
// engine, which plays each long act on a silent guest, is what would say so.
function askedOutside(source: ts.SourceFile): readonly string[] {
    const constants = constantsOf(source);
    return nodesOf(source).flatMap((node) => {
        const found = ts.isCallExpression(node) ? begun(node) : undefined;
        if (found === undefined) {
            return [];
        }
        const { act } = found;
        const step = ts.isIdentifier(found.step)
            ? constants.find(([name]) => name === found.step.getText())?.[1]
            : found.step;
        if (step === undefined || !(ts.isArrowFunction(step) || ts.isFunctionExpression(step))) {
            return [];
        }
        const same = constants.filter(([, is]) => isNamed(is) && is.getText() === act);
        const acts = new Set([act, ...same.map(([name]) => name)]);
        const outside = (part: ts.Node): boolean =>
            (isNamed(part) && acts.has(part.getText())) ||
            (ts.forEachChild(part, (child) => outside(child) || undefined) ?? false);
        return outside(step) ? [`${source.fileName}:${lineOf(node)}`] : [];
    });
}

// value: the use cases of the hypervisor, and the files that may name a technology that lends nothing: the gateway that
// says what one is, and the file that puts it on loan.
const cases = 'packages/core/machine/hypervisor/internal/application/';
const unlent = [`${cases}gateway/`, `${cases}lent.ts`];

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

    // invariant: a guest is asked through a technology on loan, whose type a use case cannot leave for the bare one.
    // What the type cannot say is said nowhere else: a question `lent.ts` lists as this Mac's own, answered from its
    // files, keeps the turn, and one that came to wait for a guest has to be moved there by hand.
    test('no use case of the hypervisor takes a technology that keeps the turn while its guest is asked', () => {
        // Given - every use case of the hypervisor
        const tree = load(filesOnDisk(root));
        const read = productFiles(tree).filter(
            (file) => file.startsWith(cases) && !unlent.some((one) => file.startsWith(one)),
        );

        // When - each is read for the bare type
        const bare = read.filter((file) =>
            nodesOf(sourceOf(tree, file)).some(
                (node) => ts.isIdentifier(node) && node.text === 'Technology',
            ),
        );

        // Then - none names it
        expect([read.length > 0, bare]).toStrictEqual([true, []]);
    });

    test.each([
        ['steppingOf(context)(async () => await stop(context));', ['a.ts:1']],
        ['const own = context;\nsteppingOf(context)(async () => await stop(own));', ['a.ts:2']],
        ['const step = async () => await stop(context);\nsteppingOf(context)(step);', ['a.ts:2']],
        ['steppingOf(ran.context)(async () => await stop(ran.context));', ['a.ts:1']],
        ['steppingOf(context)(async function () { await stop(context); });', ['a.ts:1']],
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
