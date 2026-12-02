import ts from 'typescript';

import type { Tier } from '../../../../packages/test/service.ts';
import { tierOf } from '../../../../packages/test/tiers.ts';
import { factsOf } from '../graph.ts';
import { isScript, walk } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, loading, nodesOf, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { outside, sandboxFolders } from './sandbox.ts';

const suite = /\.(?:spec|test)\.ts$/u;

// value: whether a file a test imports is a specification of one of the tiers given, its tier read as the router
// reads it; I-37 holds that text to the services' own names.
function specificationOf(tree: Tree, path: string, kept: readonly Tier[]): boolean {
    return (
        path.endsWith('.specification.ts') &&
        kept.includes(tierOf(path, tree.files.read(path) ?? ''))
    );
}

// value: every suite of a specification of the tiers given, wherever it stands: a test file that imports one.
function suitesOf(tree: Tree, kept: readonly Tier[]): readonly string[] {
    return [
        ...new Set([
            ...outside(tree),
            ...sandboxFolders.flatMap((folder) => walk(tree, folder, isScript)),
        ]),
    ].filter(
        (file) =>
            suite.test(file) &&
            factsOf(tree, file).edges.some(
                (edge) =>
                    edge.target.kind === 'local' && specificationOf(tree, edge.target.path, kept),
            ),
    );
}

// value: the tiers whose suites run real programs on the host they stand on: a cell's, and a contract's.
const real: readonly Tier[] = ['cell', 'contract'];

// value: whether a call is a `describe(...)` the file makes as it loads.
function declaring(node: ts.Node): node is ts.CallExpression {
    return (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'describe' &&
        loading(node)
    );
}

function effect(node: ts.Node): boolean {
    return (
        ts.isCallExpression(node) ||
        ts.isNewExpression(node) ||
        ts.isAwaitExpression(node) ||
        ts.isTaggedTemplateExpression(node) ||
        ts.isDeleteExpression(node) ||
        (ts.isBinaryExpression(node) &&
            node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
            node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) ||
        ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
            (node.operator === ts.SyntaxKind.PlusPlusToken ||
                node.operator === ts.SyntaxKind.MinusMinusToken))
    );
}

// invariant: a suite of a cell or a contract specification does nothing as it loads but declare: every call,
// construction, wait or assignment that runs at its top is its `describe` itself, so the router's listing run and a
// cell run the same file to the same names, and nothing runs on the guest or the VM outside a chain (TIER-R c10).
export const declaresOnly: Rule = {
    check(tree) {
        return suitesOf(tree, real).flatMap((file) =>
            nodesOf(sourceOf(tree, file))
                .filter((node) => effect(node) && !declaring(node) && loading(node))
                .map(
                    (node) =>
                        `${file}: line ${String(lineOf(node))} runs as the file loads: a real suite does nothing outside its describe`,
                ),
        );
    },
    id: 'R-04',
    name: 'a real suite does nothing outside its describe',
    protects:
        'a cell or a chain runs exactly the test it was asked for: what a suite of a cell or a contract does at its top would run on the host and in every cell',
};

function nameOf(call: ts.CallExpression): string | undefined {
    const [first] = call.arguments;
    return first === undefined ? undefined : first.getText();
}

function calledAs(call: ts.CallExpression, name: string): boolean {
    return ts.isIdentifier(call.expression) && call.expression.text === name;
}

// value: each test a body declares, with the inner describes it stands in, as bun test joins them.
function declaredIn(body: ts.Node): readonly { name: string; node: ts.Node }[] {
    const found: { name: string; node: ts.Node }[] = [];
    const visit = (node: ts.Node, inner: readonly string[]): void => {
        if (ts.isCallExpression(node) && calledAs(node, 'describe')) {
            const named = nameOf(node) ?? '';
            for (const argument of node.arguments.slice(1)) {
                visit(argument, [...inner, named]);
            }
            return;
        }
        if (ts.isCallExpression(node) && calledAs(node, 'test')) {
            const named = nameOf(node);
            if (named !== undefined) {
                found.push({ name: [...inner, named].join(' '), node });
            }
        }
        ts.forEachChild(node, (child) => {
            visit(child, inner);
        });
    };
    visit(body, []);
    return found;
}

// invariant: within the describe of a cell suite, no two tests are declared under the same name: a cell is asked for
// one name, and could not tell which of two it ran (TIER-R c11).
export const namedOnce: Rule = {
    check(tree) {
        return suitesOf(tree, ['cell']).flatMap((file) =>
            nodesOf(sourceOf(tree, file))
                .filter(declaring)
                .flatMap((call) => {
                    const described = nameOf(call) ?? '';
                    const seen = new Set<string>();
                    return call.arguments.slice(1).flatMap((body) =>
                        declaredIn(body).flatMap(({ name, node }) => {
                            if (seen.has(name)) {
                                return [
                                    `${file}: line ${String(lineOf(node))} declares ${name} twice in ${described}: a cell asked for one name could not tell which it ran`,
                                ];
                            }
                            seen.add(name);
                            return [];
                        }),
                    );
                }),
        );
    },
    id: 'R-05',
    name: 'a test of a cell suite is named once',
    protects: 'each cell runs one test, and make real counts each name once',
};

// value: the names that make a folder outside the box, and the system's own places a test may name by their path.
const makers: ReadonlySet<string> = new Set(['mkdtemp', 'mkdtempSync', 'tmpdir']);
const systemPlaces = ['/bin/', '/dev/', '/etc/', '/proc/', '/sbin/', '/sys/', '/usr/'];

// value: a text that opens a string, whose first sign is the string's: a literal, or the head of a template.
function opening(
    node: ts.Node,
): node is ts.NoSubstitutionTemplateLiteral | ts.StringLiteral | ts.TemplateHead {
    return (
        ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateHead(node)
    );
}

function pathLike(text: string): boolean {
    return /^\/[A-Za-z]/u.test(text) && !systemPlaces.some((place) => text.startsWith(place));
}

// value: the suites of a cell or a contract, and every file of a `__setup__` folder one of them reaches, however many
// `__setup__` files it goes through.
function heldFiles(tree: Tree): readonly string[] {
    const held = new Set(suitesOf(tree, real));
    const pending = [...held];
    for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
        for (const edge of factsOf(tree, file).edges) {
            const { target } = edge;
            if (
                target.kind === 'local' &&
                target.path.includes('/__setup__/') &&
                !held.has(target.path)
            ) {
                held.add(target.path);
                pending.push(target.path);
            }
        }
    }
    return [...held];
}

const fromTheBox = 'a real suite takes its folders from its service';

// invariant: a folder a suite of a cell or a contract holds comes from its service's `folder()` alone, on a real file
// system the service gives back: its files and the `__setup__` files they import make no temporary folder of their own
// and name no path but the system's own places (TIER-R c7).
export const foldersFromTheBox: Rule = {
    check(tree) {
        return heldFiles(tree).flatMap((file) =>
            nodesOf(sourceOf(tree, file)).flatMap((node) => {
                const at = `${file}: line ${String(lineOf(node))}`;
                if (ts.isIdentifier(node) && makers.has(node.text)) {
                    return [`${at} names ${node.text}: ${fromTheBox}`];
                }
                if (opening(node) && pathLike(node.text)) {
                    return [`${at} names ${node.text}: ${fromTheBox}`];
                }
                return [];
            }),
        );
    },
    id: 'R-06',
    name: 'a real suite takes its folders from its service',
    protects:
        'a folder a test holds is on a real file system its cell or contract gives back, never on the overlay, a memory file system or the host',
};
