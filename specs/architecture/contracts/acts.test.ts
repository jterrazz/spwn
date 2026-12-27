import { fileURLToPath } from 'node:url';
import ts from 'typescript';

import { filesOnDisk } from '../../__setup__/files.ts';
import { lineOf, nodesOf, productFiles, sourceOf } from '../__setup__/syntax.ts';
import { load } from '../__setup__/tree.ts';
import type { Tree } from '../__setup__/tree.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

// value: what holds the name of a call: its declaration, a handler, a holder of keys, an operation or a frame.
const CARRIER =
    /^(?:meta|(?:handler|one)\.meta\(\)|asking|holder)\.name$|^(?:one|operation|frame|told)\.call$/u;

// value: the refusals whose subject keeps the name of a call: one this build does not know has no words.
const UNKNOWN = new Set(['unknownCall']);

// value: what is read as text of a refusal's subject: a word handed to a function that says it otherwise is not.
function saidIn(node: ts.Node): readonly ts.Node[] {
    if (ts.isCallExpression(node) && !node.expression.getText().endsWith('.meta')) {
        return [];
    }
    const under: ts.Node[] = [];
    ts.forEachChild(node, (child) => {
        under.push(...saidIn(child));
    });
    return [node, ...under];
}

// value: the refusals of a file whose subject is the raw name of a call.
function refusing(tree: Tree, file: string): readonly string[] {
    const bare = file.startsWith('apps/engine/');
    return nodesOf(sourceOf(tree, file)).flatMap((node) => {
        if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) {
            return [];
        }
        const { expression: mode, name } = node.expression;
        if (!['asking', 'because', 'of'].includes(name.text) || UNKNOWN.has(mode.getText())) {
            return [];
        }
        const raw = node.arguments
            .slice(0, 1)
            .flatMap(saidIn)
            .some(
                (one) =>
                    CARRIER.test(one.getText()) ||
                    (bare && ts.isIdentifier(one) && one.text === 'name'),
            );
        return raw ? [`${file}:${String(lineOf(node))}`] : [];
    });
}

// value: the texts of a file that name a call among other words, the command that runs one by its name aside.
function naming(tree: Tree, file: string, called: RegExp): readonly string[] {
    return nodesOf(sourceOf(tree, file))
        .filter((node) => ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node))
        .filter((node) => !node.text.startsWith('call ') && called.test(node.text))
        .map((node) => `${file}:${String(lineOf(node))}`);
}

// value: the names of the calls the tree declares.
function callsOf(tree: Tree): readonly string[] {
    return productFiles(tree).flatMap((file) =>
        /\/contract\//u.test(file)
            ? [
                  ...(tree.files.read(file) ?? '').matchAll(/\bname: '(?<name>[a-z]+\.[a-z-]+)'/gu),
              ].map((one) => one.groups?.name ?? '')
            : [],
    );
}

// invariant: a person reads an act in the shared words, or as the command they type, never under the name of its call.
// The log and the JSON of an answer keep that name for a program.
describe('acts', () => {
    const tree = load(filesOnDisk(root));

    test('no refusal is about the raw name of a call', () => {
        // Given - every source of the product

        // When - the subject of each refusal is read
        const raw = productFiles(tree).flatMap((file) => refusing(tree, file));

        // Then - none is the name of a call
        expect(raw).toStrictEqual([]);
    });

    test('no text said to a person names a call among its words', () => {
        // Given - every call the tree declares
        const calls = callsOf(tree);
        const some = calls.map((name) => name.replace('.', String.raw`\.`)).join('|');
        const called = new RegExp(
            String.raw`(?:^|\s)(?:${some})[:,]?\s|\s(?:${some})(?:$|[\s:,.])`,
            'u',
        );

        // When - the texts of the product are read
        const raw = productFiles(tree).flatMap((file) => naming(tree, file, called));

        // Then - none holds one, and the calls were found
        expect(raw).toStrictEqual([]);
        expect(calls.length).toBeGreaterThan(60);
    });
});
