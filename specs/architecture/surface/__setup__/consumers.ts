import { join } from 'node:path';
import ts from 'typescript';

import { lineOf, nodesOf } from '../../__setup__/syntax.ts';
import { programOf, root } from './emit.ts';
import type { Overlay } from './emit.ts';

const owners = new Map([
    ['Manifest', ''],
    ['App', 'app.'],
    ['InstalledIf', 'app.install.script.installed-if.'],
    ['Service', 'service.'],
    ['Cookies', 'service.cookies.'],
]);

function property(symbol: ts.Symbol): string | undefined {
    for (const declaration of symbol.declarations ?? []) {
        if (
            !ts.isPropertySignature(declaration) ||
            !declaration.getSourceFile().fileName.startsWith(join(root, 'core/plugin/'))
        ) {
            continue;
        }
        const alias = declaration.parent.parent;
        if (ts.isTypeAliasDeclaration(alias)) {
            const prefix = owners.get(alias.name.text);
            if (prefix !== undefined) {
                return `${prefix}${symbol.name} effect`;
            }
        }
    }
    return undefined;
}

function access(node: ts.Node): readonly [ts.Node, ts.Node] | undefined {
    if (ts.isPropertyAccessExpression(node)) {
        return [node.expression, node.name];
    }
    if (ts.isElementAccessExpression(node)) {
        return [node.expression, node.argumentExpression];
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        return [node.parent, node.propertyName ?? node.name];
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.InKeyword) {
        return [node.right, node.left];
    }
    if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        ['Reflect.get', 'Reflect.has', 'Object.hasOwn', 'Object.getOwnPropertyDescriptor'].includes(
            node.expression.getText(),
        )
    ) {
        const [target, key] = node.arguments;
        if (target && key) {
            return [target, key];
        }
    }
    return undefined;
}

function keyOf(checker: ts.TypeChecker, key: ts.Node): string | undefined {
    if (
        ts.isIdentifier(key) &&
        (ts.isPropertyAccessExpression(key.parent) || ts.isBindingElement(key.parent))
    ) {
        return key.text;
    }
    const type = checker.getTypeAtLocation(ts.isComputedPropertyName(key) ? key.expression : key);
    return type.isStringLiteral() ? type.value : undefined;
}

// invariant: the reader checks for a service twice. Only an app-level script probe is refused here.
function validation(file: string, node: ts.Node): boolean {
    if (file === 'core/plugin/manifest.ts' && node.getText() === 'given.service') {
        const rule = ts.findAncestor(node, ts.isCallExpression);
        const name = rule?.arguments[0];
        return (
            rule?.expression.getText() === 'rule' &&
            name !== undefined &&
            ts.isStringLiteral(name) &&
            ['holds-something', 'service-provides'].includes(name.text)
        );
    }
    return (
        file === 'core/machine/plugin/internal/domain/probes.ts' &&
        node.getText() === 'sign?.script' &&
        ts.findAncestor(node, ts.isFunctionDeclaration)?.name?.text === 'appSignSaid'
    );
}

type Read = { readonly file: string; readonly line: number; readonly claim: string };

export function consumers(
    paths: readonly string[],
    overlay: Overlay,
    declared: ReadonlyMap<string, string>,
): readonly Read[] {
    const program = programOf(paths, overlay);
    const checker = program.getTypeChecker();
    const keys = new Set(
        [...declared.keys()].map((claim) => claim.split(' ')[0]?.split('.').at(-1)),
    );
    const found: Read[] = [];
    for (const file of paths) {
        const source = program.getSourceFile(join(root, file));
        if (!source) {
            throw new Error(`unread production file ${file}`);
        }
        for (const node of nodesOf(source)) {
            const pair = access(node);
            if (!pair) {
                continue;
            }
            const [target, key] = pair;
            const name = keyOf(checker, key);
            if (name !== undefined && !keys.has(name)) {
                continue;
            }
            const type = checker.getTypeAtLocation(target).getNonNullableType();
            for (const symbol of type.getProperties()) {
                if (name !== undefined && symbol.name !== name) {
                    continue;
                }
                const claim = property(symbol);
                if (claim !== undefined && declared.has(claim) && !validation(file, node)) {
                    found.push({ file, line: lineOf(node), claim });
                }
            }
        }
    }
    return found;
}
