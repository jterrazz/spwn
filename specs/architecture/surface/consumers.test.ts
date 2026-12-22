import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

import {
    declarations,
    declaredFile,
} from '../../../core/plugin/specs/schema/provision/__setup__/cases.ts';
import { filesOnDisk } from '../../__setup__/files.ts';
import { lineOf, nodesOf, productFiles } from '../__setup__/syntax.ts';
import { load } from '../__setup__/tree.ts';
import { programOf, root } from './__setup__/emit.ts';
import type { Overlay } from './__setup__/emit.ts';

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

const readers = new Set([
    'Object.getOwnPropertyDescriptor',
    'Object.hasOwn',
    'Reflect.get',
    'Reflect.has',
]);

function asked(node: ts.Node): readonly [ts.Node, ts.Node] | undefined {
    if (!ts.isCallExpression(node) || !readers.has(node.expression.getText())) {
        return undefined;
    }
    const [target, key] = node.arguments;
    return target && key ? [target, key] : undefined;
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
    return asked(node);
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

type Read = { readonly claim: string; readonly file: string; readonly line: number };

function claimsOf(
    checker: ts.TypeChecker,
    keys: ReadonlySet<string | undefined>,
    node: ts.Node,
): readonly string[] {
    const pair = access(node);
    if (!pair) {
        return [];
    }
    const [target, key] = pair;
    const name = keyOf(checker, key);
    if (name !== undefined && !keys.has(name)) {
        return [];
    }
    return checker
        .getTypeAtLocation(target)
        .getNonNullableType()
        .getProperties()
        .filter((symbol) => name === undefined || symbol.name === name)
        .flatMap((symbol) => property(symbol) ?? []);
}

function consumers(
    paths: readonly string[],
    overlay: Overlay,
    declared: ReadonlyMap<string, string>,
): readonly Read[] {
    const program = programOf(paths, overlay);
    const checker = program.getTypeChecker();
    const keys = new Set(
        [...declared.keys()].map((claim) => claim.split(' ')[0]?.split('.').at(-1)),
    );
    return paths.flatMap((file) => {
        const source = program.getSourceFile(join(root, file));
        if (!source) {
            throw new Error(`unread production file ${file}`);
        }
        return nodesOf(source).flatMap((node) =>
            claimsOf(checker, keys, node)
                .filter((claim) => declared.has(claim) && !validation(file, node))
                .map((claim) => ({ claim, file, line: lineOf(node) })),
        );
    });
}

const sample = 'core/plugin/consumer.ts';
const example = `import type { Manifest, Service, Cookies, InstalledIf } from './manifest.ts';
export function consume(plugin: Manifest, service: Service, cookies: Cookies, probe: InstalledIf) {
    const { permissions: needed } = plugin;
    const app = plugin.app;
    const key = 'updates';
    return [needed, app?.[key], app?.bundle, plugin.service, service.entry,
        service['cookies'], cookies.domains, cookies.names, probe.script];
}
export const unrelated = (item: { service: string }) => item.service;
`;

describe('consumers', () => {
    test('a new production read needs an effect case before its declaration can stand', () => {
        // Given - all production files and a reader outside the install and update paths
        const files = productFiles(load(filesOnDisk(root)));
        const declared = declarations(readFileSync(join(root, declaredFile), 'utf8'));
        const found = consumers([...files, sample], { [sample]: example }, declared);

        // Then - every declared field is caught on the sample and only validation reads it in production
        expect(
            found
                .filter(({ file }) => file === sample)
                .map(({ claim }) => claim)
                .toSorted(),
        ).toStrictEqual([...declared.keys()].toSorted());
        expect(found.filter(({ file }) => file !== sample)).toStrictEqual([]);
    });
});
